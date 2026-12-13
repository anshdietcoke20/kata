import type { UserDocument } from '../models/user.model.js';

// Lets controllers use req.user after the authenticate middleware has run
declare global {
  namespace Express {
    interface Request {
      user?: UserDocument;
    }
  }
}

export {};
