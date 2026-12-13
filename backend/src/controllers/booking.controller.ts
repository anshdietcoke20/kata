import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { Event } from '../models/event.model.js';
import { Booking, type BookingDocument } from '../models/booking.model.js';
import { bookSchema, addSeatsSchema } from '../schemas/booking.schema.js';
import { HttpError } from '../utils/HttpError.js';
import { validate } from '../utils/validate.js';
import { currentUser } from '../utils/currentUser.js';

const eventNotFound = () => new HttpError(404, 'Event not found', { code: 'EVENT_NOT_FOUND' });
const eventStarted = () => new HttpError(409, 'This event has already started', { code: 'EVENT_STARTED' });
const alreadyCancelled = () => new HttpError(409, 'Booking is already cancelled', { code: 'ALREADY_CANCELLED' });

// POST /api/events/:id/book
export async function bookTickets(req: Request, res: Response) {
  const user = currentUser(req);
  const { tickets } = validate(bookSchema, req.body);
  const eventId = req.params.id;
  let booking: BookingDocument | undefined;

  await mongoose.connection.transaction(async (session) => {
    // ONE atomic step: only matches if the event is upcoming AND has enough seats, and takes
    // the seats in the same operation. Two buyers can never both get the last seat.
    const event = await Event.findOneAndUpdate(
      { _id: eventId, dateTime: { $gt: new Date() }, seatsAvailable: { $gte: tickets } },
      { $inc: { seatsAvailable: -tickets } },
      { returnDocument: 'after', session },
    );

    if (!event) {
      // nothing matched: work out which rule failed, for a helpful error
      const current = await Event.findById(eventId).session(session);
      if (!current) throw eventNotFound();
      if (current.dateTime <= new Date()) throw eventStarted();
      throw new HttpError(409, `Only ${current.seatsAvailable} seat(s) left`, { code: 'INSUFFICIENT_SEATS' });
    }

    // created in the same transaction: if this fails, the seats above are given back automatically
    [booking] = await Booking.create(
      [
        {
          user: user._id,
          event: event._id,
          eventSnapshot: { code: event.code, name: event.name, venue: event.venue, dateTime: event.dateTime },
          tickets,
          unitPrice: event.ticketPrice,
          totalPrice: Math.round(event.ticketPrice * tickets * 100) / 100,
        },
      ],
      { session },
    );
  });

  res.status(201).json({ booking });
}

// POST /api/events/:id/add-seats (admin): adds to the current count
export async function addSeats(req: Request, res: Response) {
  const { seats } = validate(addSeatsSchema, req.body);

  const event = await Event.findOneAndUpdate(
    { _id: req.params.id, dateTime: { $gt: new Date() } },
    { $inc: { seatsAvailable: seats } },
    { returnDocument: 'after' },
  );
  if (!event) {
    if (!(await Event.exists({ _id: req.params.id }))) throw eventNotFound();
    throw eventStarted();
  }
  res.json({ event });
}

// GET /api/bookings/me
export async function myBookings(req: Request, res: Response) {
  const user = currentUser(req);
  const items = await Booking.find({ user: user._id }).sort({ bookedAt: -1, _id: -1 });
  res.json({ items });
}

// POST /api/bookings/:id/cancel
export async function cancelBooking(req: Request, res: Response) {
  const user = currentUser(req);
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new HttpError(404, 'Booking not found', { code: 'BOOKING_NOT_FOUND' });
  if (!booking.user.equals(user._id)) {
    throw new HttpError(403, 'You can only cancel your own bookings', { code: 'FORBIDDEN' });
  }
  if (booking.status === 'cancelled') throw alreadyCancelled();

  // use the live event date (it may have been rescheduled since booking)
  const event = await Event.findById(booking.event);
  if (!event || event.dateTime <= new Date()) throw eventStarted();

  let updated: BookingDocument | null = null;
  await mongoose.connection.transaction(async (session) => {
    // the status: 'confirmed' condition makes this the single winner if two cancels race
    updated = await Booking.findOneAndUpdate(
      { _id: booking._id, status: 'confirmed' },
      { status: 'cancelled', cancelledAt: new Date(), cancelReason: 'USER' },
      { returnDocument: 'after', session },
    );
    if (!updated) throw alreadyCancelled();

    // give the seats back
    await Event.updateOne({ _id: booking.event }, { $inc: { seatsAvailable: booking.tickets } }, { session });
  });

  res.json({ booking: updated });
}
