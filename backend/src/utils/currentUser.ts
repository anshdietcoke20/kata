import type { Request } from 'express';
import type { UserDocument } from '../models/user.model.js';
import { HttpError } from './HttpError.js';

// req.user is set by authenticate; this narrows the type for controllers on protected routes
export function currentUser(req: Request): UserDocument {
  if (!req.user) throw new HttpError(401, 'Authentication required', { code: 'NO_TOKEN' });
  return req.user;
}
