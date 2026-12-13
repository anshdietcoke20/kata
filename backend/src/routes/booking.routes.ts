import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { myBookings, cancelBooking } from '../controllers/booking.controller.js';

const bookingRouter = Router();

bookingRouter.use(authenticate);

bookingRouter.get('/me', myBookings);
bookingRouter.post('/:id/cancel', cancelBooking);

export default bookingRouter;
