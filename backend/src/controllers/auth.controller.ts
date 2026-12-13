import crypto from 'node:crypto';
import type { Request, Response, CookieOptions } from 'express';
import bcrypt from 'bcrypt';
import jwt, { type JwtPayload, type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, type UserDocument } from '../models/user.model.js';
import { registerSchema, loginSchema } from '../schemas/auth.schema.js';
import { HttpError } from '../utils/HttpError.js';
import { validate } from '../utils/validate.js';

const SALT_ROUNDS = 12;
// used when the email doesn't exist, so that path takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync('dummy-password', SALT_ROUNDS);

const REFRESH_COOKIE = 'refreshToken';
const REFRESH_COOKIE_BASE: CookieOptions = {
  httpOnly: true, // JS in the browser can't read it (XSS can't steal it)
  secure: env.COOKIE_SECURE, // HTTPS only (on by default in production)
  sameSite: 'strict', // not sent on requests coming from other sites (CSRF)
  path: '/api/auth', // only sent to /api/auth/* routes
};
const REFRESH_COOKIE_OPTIONS: CookieOptions = { ...REFRESH_COOKIE_BASE, maxAge: 7 * 24 * 60 * 60 * 1000 }; // 7 days

// fast hash is fine here: the token is long and random (bcrypt would cut it at 72 bytes)
const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

const publicUser = (user: UserDocument) => ({ id: user._id, name: user.name, email: user.email, role: user.role });

// POST /api/auth/register
export async function register(req: Request, res: Response) {
  // 1. validate (also trims + lowercases the email); confirmPassword is dropped here
  const { name, email, password } = validate(registerSchema, req.body);

  // 2. quick check: is the email already taken?
  if (await User.exists({ email })) {
    throw new HttpError(409, 'Email already registered', { code: 'EMAIL_TAKEN' });
  }

  // 3. hash + save. If two requests race past step 2, the unique index throws 11000
  //    and errorHandler turns it into the same 409.
  const hash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, password: hash });

  res.status(201).json({ user: { ...publicUser(user), createdAt: user.createdAt } });
}

// POST /api/auth/login
export async function login(req: Request, res: Response) {
  const { email, password } = validate(loginSchema, req.body);

  // the password hash is hidden by select: false in the model, so ask for it
  const user = await User.findOne({ email }).select('+password');

  // compare against a dummy hash when there's no user, so both paths take the same time
  const passwordOk = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
  if (!user || !passwordOk) {
    // same message for both: don't reveal which emails are registered
    throw new HttpError(401, 'Invalid email or password', { code: 'INVALID_CREDENTIALS' });
  }

  const accessToken = await issueTokens(user, res);
  res.status(200).json({ accessToken, user: publicUser(user) });
}

// POST /api/auth/refresh
export async function refresh(req: Request, res: Response) {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
  if (!token) {
    throw new HttpError(401, 'No refresh token', { code: 'NO_REFRESH_TOKEN' });
  }

  const invalid = new HttpError(401, 'Invalid or expired refresh token', { code: 'INVALID_REFRESH_TOKEN' });
  const payload = verifyRefreshToken(token);
  if (!payload?.sub) throw invalid;

  // must be the token we saved last time (not an old rotated one, not one from before logout)
  const user = await User.findById(payload.sub).select('+refreshTokenHash');
  if (!user || user.refreshTokenHash !== sha256(token)) throw invalid;

  // rotate: new access + new refresh token; the old refresh token stops working
  const accessToken = await issueTokens(user, res);
  res.status(200).json({ accessToken, user: publicUser(user) });
}

// POST /api/auth/logout
// Uses the refresh cookie, not the access token, so it works even after the access token expired.
// Always 204: logging out must never fail.
export async function logout(req: Request, res: Response) {
  const token: string | undefined = req.cookies?.[REFRESH_COOKIE];
  const payload = token ? verifyRefreshToken(token) : null;

  if (payload?.sub) {
    await User.findByIdAndUpdate(payload.sub, { refreshTokenHash: null });
  }

  // same name + path as when it was set, or the browser keeps the old cookie
  res.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_BASE);
  res.sendStatus(204);
}

// returns the payload, or null if the token is tampered with / expired / signed with another secret
function verifyRefreshToken(token: string): JwtPayload | null {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
  } catch {
    return null;
  }
}

// Shared by login and refresh: signs both tokens, saves the refresh hash, sets the cookie.
async function issueTokens(user: UserDocument, res: Response): Promise<string> {
  const accessToken = jwt.sign({ sub: user._id.toString(), role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });

  // jti makes every refresh token unique, even two issued in the same second
  const refreshToken = jwt.sign({ sub: user._id.toString(), jti: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });

  user.refreshTokenHash = sha256(refreshToken);
  await user.save();

  res.cookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);
  return accessToken;
}
