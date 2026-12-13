import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import authRouter from './routes/auth.routes.js';
import eventRouter from './routes/event.routes.js';
import bookingRouter from './routes/booking.routes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { env } from './config/env.js';
import { ensureDB } from './db/connect.js';

// Builds the app but does NOT open a port.
// index.ts uses it to run the server (EC2/local); Vercel imports it directly as a function;
// tests import it with supertest.
const app = express();

// behind Vercel/nginx, read the client IP from X-Forwarded-For (only from that many trusted hops)
if (env.TRUST_PROXY > 0) app.set('trust proxy', env.TRUST_PROXY);

app.use(helmet()); // safe default security headers
app.use(
  cors({
    origin: env.CLIENT_ORIGIN, // the React app
    credentials: true, // allow the refresh cookie
  }),
);
app.use(express.json({ limit: '10kb' })); // parse JSON bodies -> req.body; reject huge bodies
app.use(cookieParser()); // parse the Cookie header -> req.cookies

app.get('/beat', (_req, res) => {
  res.send('API is running');
});

// Make sure MongoDB is connected before any API route runs. On EC2/local, index.ts already
// connected, so this is a no-op; on Vercel it opens the connection on the first request.
// (Tests connect their own in-memory DB and set no MONGODB_URI, so this is skipped there.)
app.use('/api', async (_req, _res, next) => {
  if (env.MONGODB_URI) await ensureDB(env.MONGODB_URI);
  next();
});

// slow down password guessing: 20 login/register attempts per 15 min per IP (off in tests)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { message: 'Too many attempts, try again later', code: 'RATE_LIMITED' },
});
app.use(['/api/auth/login', '/api/auth/register'], authLimiter);

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/bookings', bookingRouter);

app.use(notFound); // no route matched
app.use(errorHandler); // must be last

export default app;
