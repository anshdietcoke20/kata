import type { Request, Response } from 'express';
import mongoose, { type QueryFilter } from 'mongoose';
import { Event, type EventAttrs } from '../models/event.model.js';
import { Booking } from '../models/booking.model.js';
import {
  createEventSchema,
  updateEventSchema,
  listEventsSchema,
  searchEventsSchema,
  type Pagination,
} from '../schemas/event.schema.js';
import { HttpError } from '../utils/HttpError.js';
import { validate } from '../utils/validate.js';
import { escapeRegex } from '../utils/escapeRegex.js';

const eventNotFound = () => new HttpError(404, 'Event not found', { code: 'EVENT_NOT_FOUND' });

// runs the query with pagination and returns the common list shape
async function paginate(filter: QueryFilter<EventAttrs>, { page, limit }: Pagination) {
  const [items, total] = await Promise.all([
    Event.find(filter).sort({ dateTime: 1 }).skip((page - 1) * limit).limit(limit),
    Event.countDocuments(filter),
  ]);
  return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
}

// GET /api/events -> upcoming events, soonest first
export async function listEvents(req: Request, res: Response) {
  const query = validate(listEventsSchema, req.query);
  res.json(await paginate({ dateTime: { $gt: new Date() } }, query));
}

// GET /api/events/search?name&venue&category&from&to&minPrice&maxPrice
export async function searchEvents(req: Request, res: Response) {
  const q = validate(searchEventsSchema, req.query);

  const dateTime: Record<string, Date> = { $gt: new Date() }; // only upcoming
  if (q.from) dateTime.$gte = q.from;
  if (q.to) dateTime.$lte = q.to;

  const filter: Record<string, unknown> = { dateTime };
  if (q.name) filter.name = { $regex: escapeRegex(q.name), $options: 'i' };
  if (q.venue) filter.venue = { $regex: escapeRegex(q.venue), $options: 'i' };
  if (q.category) filter.category = q.category;
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    const ticketPrice: Record<string, number> = {};
    if (q.minPrice !== undefined) ticketPrice.$gte = q.minPrice;
    if (q.maxPrice !== undefined) ticketPrice.$lte = q.maxPrice;
    filter.ticketPrice = ticketPrice;
  }

  res.json(await paginate(filter as QueryFilter<EventAttrs>, q));
}

// POST /api/events (admin). A duplicate code hits the unique index -> 409 in errorHandler.
export async function createEvent(req: Request, res: Response) {
  const data = validate(createEventSchema, req.body);
  const event = await Event.create(data);
  res.status(201).json({ event });
}

// PUT /api/events/:id (admin)
export async function updateEvent(req: Request, res: Response) {
  const data = validate(updateEventSchema, req.body);
  const event = await Event.findByIdAndUpdate(req.params.id, data, { returnDocument: 'after', runValidators: true });
  if (!event) throw eventNotFound();
  res.json({ event });
}

// DELETE /api/events/:id (admin): delete the event AND cancel its bookings, all or nothing
export async function deleteEvent(req: Request, res: Response) {
  await mongoose.connection.transaction(async (session) => {
    const event = await Event.findByIdAndDelete(req.params.id, { session });
    if (!event) throw eventNotFound(); // throwing aborts the transaction

    await Booking.updateMany(
      { event: event._id, status: 'confirmed' },
      { status: 'cancelled', cancelledAt: new Date(), cancelReason: 'EVENT_DELETED' },
      { session },
    );
  });
  res.sendStatus(204);
}
