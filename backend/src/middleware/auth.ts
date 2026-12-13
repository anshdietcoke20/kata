import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/user.model.js';
import { HttpError } from '../utils/HttpError.js';

const invalidToken = () => new HttpError(401, 'Invalid or expired token', { code: 'INVALID_TOKEN' });

// Checks "Authorization: Bearer <access token>" and loads the user into req.user.
// Loading from the DB means deleted users are locked out and the role is always current.
export const authenticate: RequestHandler = async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Authentication required', { code: 'NO_TOKEN' });
  }

  let userId: string | undefined;
  try {
    userId = (jwt.verify(token, env.JWT_ACCESS_SECRET) as jwt.JwtPayload).sub;
  } catch {
    throw invalidToken();
  }

  const user = userId ? await User.findById(userId) : null;
  if (!user) throw invalidToken();

  req.user = user;
  next();
};

// Must run after authenticate. Uses the role from the DB, never the one inside the token.
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'admin') {
    throw new HttpError(403, 'Admin access required', { code: 'FORBIDDEN' });
  }
  next();
};
