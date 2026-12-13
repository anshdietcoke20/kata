import express from 'express';
import cookieParser from 'cookie-parser';
import authRouter from './routes/auth.routes.js';
import eventRouter from './routes/event.routes.js';
import bookingRouter from './routes/booking.routes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

// Builds the app but does NOT connect the DB or open a port.
// index.ts uses it to run the server; tests import it directly with supertest.
const app = express();

app.use(express.json({ limit: '10kb' })); // parse JSON bodies -> req.body; reject huge bodies
app.use(cookieParser()); // parse the Cookie header -> req.cookies

app.get('/beat', (_req, res) => {
  res.send('API is running');
});

app.use('/api/auth', authRouter);
app.use('/api/events', eventRouter);
app.use('/api/bookings', bookingRouter);

app.use(notFound); // no route matched
app.use(errorHandler); // must be last

export default app;
