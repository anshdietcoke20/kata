import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import {
  listEvents,
  searchEvents,
  createEvent,
  updateEvent,
  deleteEvent,
} from '../controllers/event.controller.js';
import { bookTickets, addSeats } from '../controllers/booking.controller.js';

const eventRouter = Router();

eventRouter.use(authenticate); // every events route needs a logged-in user

// '/search' must come BEFORE '/:id', or Express treats "search" as an id
eventRouter.get('/', listEvents);
eventRouter.get('/search', searchEvents);
eventRouter.post('/', requireAdmin, createEvent);
eventRouter.put('/:id', requireAdmin, updateEvent);
eventRouter.delete('/:id', requireAdmin, deleteEvent);

// these URLs start with /api/events, so they live in this router
eventRouter.post('/:id/book', bookTickets);
eventRouter.post('/:id/add-seats', requireAdmin, addSeats);

export default eventRouter;
