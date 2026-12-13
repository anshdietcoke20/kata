import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../utils/HttpError.js';

const DUPLICATE_MESSAGES: Record<string, string> = {
  email: 'Email already registered',
  code: 'Event code already exists',
};

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found`, code: 'ROUTE_NOT_FOUND' });
};

// Last middleware: every thrown error ends up here (Express 5 forwards async errors itself).
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ message: err.message, code: err.code, errors: err.errors });
    return;
  }
  // unique index violation (e.g. two requests racing past the "already exists" check)
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'value';
    res.status(409).json({ message: DUPLICATE_MESSAGES[field] ?? `${field} already exists`, code: 'DUPLICATE' });
    return;
  }
  // malformed ObjectId in the URL, e.g. /api/events/abc
  if (err?.name === 'CastError') {
    res.status(400).json({ message: `Invalid ${err.path}`, code: 'INVALID_ID' });
    return;
  }
  // body that isn't valid JSON
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ message: 'Malformed JSON body', code: 'BAD_JSON' });
    return;
  }
  console.error(err);
  res.status(500).json({ message: 'Something went wrong', code: 'INTERNAL' });
};
