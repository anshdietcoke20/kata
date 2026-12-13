import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { Response } from 'supertest';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';

type Body = Record<string, unknown>;

const validUser = {
  name: 'Ansh',
  email: 'ansh@example.com',
  password: 'secret123',
  confirmPassword: 'secret123',
};

const register = (body: Body = validUser) => request(app).post('/api/auth/register').send(body);
const login = (body: Body = { email: validUser.email, password: validUser.password }) =>
  request(app).post('/api/auth/login').send(body);

// all Set-Cookie headers as an array
const setCookies = (res: Response): string[] => {
  const header = res.headers['set-cookie'] as unknown as string[] | string | undefined;
  return Array.isArray(header) ? header : header ? [header] : [];
};

// pulls "refreshToken=<value>" out of the Set-Cookie header
const refreshCookieFrom = (res: Response): string =>
  setCookies(res).find((c) => c.startsWith('refreshToken='))?.split(';')[0] ?? '';

describe('POST /api/auth/register', () => {
  it('creates a user and returns 201 without the password', async () => {
    const res = await register();

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Ansh', email: 'ansh@example.com' });
    expect(res.body.user.id).toBeDefined();
    expect(res.body.user.password).toBeUndefined();
  });

  it('stores a bcrypt hash, never the plain password', async () => {
    await register();
    const user = (await User.findOne({ email: validUser.email }).select('+password'))!;

    expect(user.password).not.toBe(validUser.password);
    expect(user.password).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
  });

  it('trims and lowercases the email', async () => {
    const res = await register({ ...validUser, email: '  Ansh@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('ansh@example.com');
  });

  it('returns 409 when the email is already registered', async () => {
    await register();
    const res = await register({ ...validUser, email: 'ANSH@example.com' });

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Email already registered');
  });

  it('allows only one account when two requests race with the same email', async () => {
    const [a, b] = await Promise.all([register(), register()]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await User.countDocuments({ email: validUser.email })).toBe(1);
  });

  it('returns 400 with field errors for invalid input', async () => {
    const res = await register({ name: 'A', email: 'nope', password: 'short', confirmPassword: 'x' });

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors)).toEqual(
      expect.arrayContaining(['name', 'email', 'password', 'confirmPassword']),
    );
  });

  it('returns 400 when passwords do not match', async () => {
    const res = await register({ ...validUser, confirmPassword: 'secret124' });

    expect(res.status).toBe(400);
    expect(res.body.errors.confirmPassword).toContain('Passwords do not match');
  });

  it('returns 400 with every field listed when the body is empty', async () => {
    const res = await request(app).post('/api/auth/register');

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors)).toHaveLength(4);
  });

  it('ignores extra fields like role', async () => {
    await register({ ...validUser, role: 'admin' });
    const user = (await User.findOne({ email: validUser.email }).lean())!;

    expect(user.role).not.toBe('admin');
  });
});

describe('POST /api/auth/login', () => {
  it('returns 200 with an access token for the right credentials', async () => {
    await register();
    const res = await login();

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: validUser.email });
    const payload = jwt.verify(res.body.accessToken, env.JWT_ACCESS_SECRET) as JwtPayload;
    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.exp! - payload.iat!).toBe(15 * 60); // 15 minutes
  });

  it('sets the refresh token as an httpOnly cookie, not in the body', async () => {
    await register();
    const res = await login();
    const cookie = setCookies(res).find((c) => c.startsWith('refreshToken='));

    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
    expect(res.body.refreshToken).toBeUndefined();
  });

  it('accepts the email in any case and with spaces', async () => {
    await register();
    const res = await login({ email: '  ANSH@example.com ', password: validUser.password });

    expect(res.status).toBe(200);
  });

  it('returns the same 401 for a wrong password and an unknown email', async () => {
    await register();
    const wrongPassword = await login({ email: validUser.email, password: 'wrong999' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: validUser.password });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body); // reveals nothing about which emails exist
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/api/auth/login');

    expect(res.status).toBe(400);
    expect(Object.keys(res.body.errors)).toEqual(expect.arrayContaining(['email', 'password']));
  });
});

describe('POST /api/auth/refresh', () => {
  const loginAndGetCookie = async () => {
    await register();
    return refreshCookieFrom(await login());
  };

  it('returns a new access token for a valid refresh cookie', async () => {
    const cookie = await loginAndGetCookie();
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect((jwt.verify(res.body.accessToken, env.JWT_ACCESS_SECRET) as JwtPayload).sub).toBeDefined();
  });

  it('rotates: issues a new refresh cookie and the old one stops working', async () => {
    const oldCookie = await loginAndGetCookie();
    const first = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    const newCookie = refreshCookieFrom(first);

    expect(newCookie).toBeDefined();
    expect(newCookie).not.toBe(oldCookie);

    const reuseOld = await request(app).post('/api/auth/refresh').set('Cookie', oldCookie);
    expect(reuseOld.status).toBe(401);

    const useNew = await request(app).post('/api/auth/refresh').set('Cookie', newCookie);
    expect(useNew.status).toBe(200);
  });

  it('returns 401 when there is no cookie', async () => {
    const res = await request(app).post('/api/auth/refresh');

    expect(res.status).toBe(401);
  });

  it('returns 401 for a tampered token', async () => {
    const res = await request(app).post('/api/auth/refresh').set('Cookie', 'refreshToken=abc.def.ghi');

    expect(res.status).toBe(401);
  });

  it('returns 401 for a token signed with the access secret instead of the refresh secret', async () => {
    await register();
    const user = (await User.findOne({ email: validUser.email }))!;
    const wrongKind = jwt.sign({ sub: user._id.toString() }, env.JWT_ACCESS_SECRET);
    const res = await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${wrongKind}`);

    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    await register();
    const user = (await User.findOne({ email: validUser.email }))!;
    const expired = jwt.sign({ sub: user._id.toString() }, env.JWT_REFRESH_SECRET, {
      expiresIn: -10, // already expired
    });
    const res = await request(app).post('/api/auth/refresh').set('Cookie', `refreshToken=${expired}`);

    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  const loginAndGetCookie = async () => {
    await register();
    return refreshCookieFrom(await login());
  };
  const logout = (cookie?: string) => {
    const req = request(app).post('/api/auth/logout');
    return cookie ? req.set('Cookie', cookie) : req;
  };

  it('returns 204 and clears the refresh cookie', async () => {
    const cookie = await loginAndGetCookie();
    const res = await logout(cookie);

    expect(res.status).toBe(204);
    const cleared = setCookies(res).find((c) => c.startsWith('refreshToken='));
    expect(cleared).toBeDefined();
    expect(cleared).toMatch(/^refreshToken=;/); // empty value
    expect(cleared).toMatch(/Expires=Thu, 01 Jan 1970/); // expired -> browser deletes it
    expect(cleared).toMatch(/Path=\/api\/auth/); // same path, or the browser won't clear it
  });

  it('removes the refresh token hash from the database', async () => {
    const cookie = await loginAndGetCookie();
    await logout(cookie);
    const user = (await User.findOne({ email: validUser.email }).select('+refreshTokenHash'))!;

    expect(user.refreshTokenHash).toBeNull();
  });

  it('makes the old refresh token useless', async () => {
    const cookie = await loginAndGetCookie();
    await logout(cookie);
    const res = await request(app).post('/api/auth/refresh').set('Cookie', cookie);

    expect(res.status).toBe(401);
  });

  it('does not need an access token (works after the access token has expired)', async () => {
    const cookie = await loginAndGetCookie();
    const res = await logout(cookie); // note: no Authorization header

    expect(res.status).toBe(204);
  });

  it('still returns 204 and clears the cookie when there is no cookie', async () => {
    const res = await logout();

    expect(res.status).toBe(204);
    expect(setCookies(res).some((c) => c.startsWith('refreshToken=;'))).toBe(true);
  });

  it('still returns 204 for an invalid or tampered cookie', async () => {
    const res = await logout('refreshToken=abc.def.ghi');

    expect(res.status).toBe(204);
  });

  it('is safe to call twice', async () => {
    const cookie = await loginAndGetCookie();
    const first = await logout(cookie);
    const second = await logout(cookie);

    expect(first.status).toBe(204);
    expect(second.status).toBe(204);
  });
});
