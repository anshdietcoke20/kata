import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose, { type Types } from 'mongoose';
import app from '../src/app.js';
import { Event } from '../src/models/event.model.js';
import { Booking } from '../src/models/booking.model.js';
import { createUser, createEvent, inDays, type TestUser } from './helpers.js';

let admin: TestUser;
let user: TestUser;

beforeEach(async () => {
  admin = await createUser({ role: 'admin' });
  user = await createUser();
});

type Id = Types.ObjectId | string;

const book = (eventId: Id, body: Record<string, unknown>, auth = user.auth) =>
  request(app).post(`/api/events/${eventId}/book`).set(auth).send(body);
const seatsOf = async (id: Id) => (await Event.findById(id))!.seatsAvailable;

describe('POST /api/events/:id/book', () => {
  it('books tickets, returns 201 and lowers the seat count', async () => {
    const event = await createEvent({ seatsAvailable: 10, ticketPrice: 2500 });
    const res = await book(event._id, { tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      tickets: 3,
      unitPrice: 2500,
      totalPrice: 7500,
      status: 'confirmed',
      event: event._id.toString(),
    });
    expect(res.body.booking.eventSnapshot).toMatchObject({ code: event.code, name: event.name });
    expect(await seatsOf(event._id)).toBe(7);
  });

  it('stores the booking record in the database', async () => {
    const event = await createEvent();
    await book(event._id, { tickets: 1 });
    const saved = (await Booking.findOne({ event: event._id }))!;

    expect(saved.user.toString()).toBe(user.user._id.toString());
  });

  it('allows booking exactly the remaining seats', async () => {
    const event = await createEvent({ seatsAvailable: 4 });
    const res = await book(event._id, { tickets: 4 });

    expect(res.status).toBe(201);
    expect(await seatsOf(event._id)).toBe(0);
  });

  it('rejects more tickets than seats left (409) and keeps the seat count', async () => {
    const event = await createEvent({ seatsAvailable: 2 });
    const res = await book(event._id, { tickets: 3 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('INSUFFICIENT_SEATS');
    expect(await seatsOf(event._id)).toBe(2);
  });

  it('rejects booking an event that has already started (409)', async () => {
    const event = await createEvent({ dateTime: inDays(-1).toISOString() });
    const res = await book(event._id, { tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EVENT_STARTED');
  });

  it.each([
    ['zero', 0],
    ['negative', -1],
    ['fractional', 2.5],
    ['a string', '2'],
    ['missing', undefined],
  ])('rejects %s tickets (400) and keeps the seat count', async (_label, tickets) => {
    const event = await createEvent({ seatsAvailable: 10 });
    const res = await book(event._id, { tickets });

    expect(res.status).toBe(400);
    expect(await seatsOf(event._id)).toBe(10);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await book(new mongoose.Types.ObjectId(), { tickets: 1 });
    expect(res.status).toBe(404);
  });

  it('requires a token (401)', async () => {
    const event = await createEvent();
    const res = await request(app).post(`/api/events/${event._id}/book`).send({ tickets: 1 });
    expect(res.status).toBe(401);
  });

  it('never oversells when many people book the last seats at the same time', async () => {
    const event = await createEvent({ seatsAvailable: 5 });
    const buyers = await Promise.all(Array.from({ length: 10 }, () => createUser()));

    const results = await Promise.all(buyers.map((b) => book(event._id, { tickets: 1 }, b.auth)));

    expect(results.filter((r) => r.status === 201)).toHaveLength(5);
    expect(results.filter((r) => r.status === 409)).toHaveLength(5);
    expect(await seatsOf(event._id)).toBe(0);
    expect(await Booking.countDocuments({ event: event._id, status: 'confirmed' })).toBe(5);
  });

  it('keeps the price paid even if the event price changes later', async () => {
    const event = await createEvent({ ticketPrice: 1000 });
    const res = await book(event._id, { tickets: 2 });
    await request(app).put(`/api/events/${event._id}`).set(admin.auth).send({ ticketPrice: 9999 });

    const saved = (await Booking.findById(res.body.booking.id))!;
    expect(saved.totalPrice).toBe(2000);
  });
});

describe('POST /api/events/:id/add-seats (admin)', () => {
  const addSeats = (id: Id, body: Record<string, unknown>, auth = admin.auth) =>
    request(app).post(`/api/events/${id}/add-seats`).set(auth).send(body);

  it('adds seats to the current count and returns 200', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const res = await addSeats(event._id, { seats: 50 });

    expect(res.status).toBe(200);
    expect(res.body.event.seatsAvailable).toBe(60);
  });

  it.each([
    ['zero', 0],
    ['negative', -5],
    ['fractional', 1.5],
    ['a string', '5'],
  ])('rejects %s seats (400)', async (_label, seats) => {
    const event = await createEvent({ seatsAvailable: 10 });
    const res = await addSeats(event._id, { seats });

    expect(res.status).toBe(400);
    expect(await seatsOf(event._id)).toBe(10);
  });

  it('rejects adding seats to a past event (409)', async () => {
    const event = await createEvent({ dateTime: inDays(-1).toISOString() });
    const res = await addSeats(event._id, { seats: 5 });
    expect(res.status).toBe(409);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await addSeats(new mongoose.Types.ObjectId(), { seats: 5 });
    expect(res.status).toBe(404);
  });

  it('is forbidden for normal users (403)', async () => {
    const event = await createEvent();
    const res = await addSeats(event._id, { seats: 5 }, user.auth);
    expect(res.status).toBe(403);
  });
});

describe('GET /api/bookings/me', () => {
  it("returns only the current user's bookings, newest first", async () => {
    const e1 = await createEvent({ code: 'FIRST' });
    const e2 = await createEvent({ code: 'SECOND' });
    const other = await createUser();
    await book(e1._id, { tickets: 1 });
    await book(e2._id, { tickets: 2 });
    await book(e1._id, { tickets: 1 }, other.auth);

    const res = await request(app).get('/api/bookings/me').set(user.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((b: { eventSnapshot: { code: string } }) => b.eventSnapshot.code)).toEqual(['SECOND', 'FIRST']);
  });

  it('still shows a booking after its event was deleted', async () => {
    const event = await createEvent({ code: 'GONE' });
    await book(event._id, { tickets: 1 });
    await request(app).delete(`/api/events/${event._id}`).set(admin.auth);

    const res = await request(app).get('/api/bookings/me').set(user.auth);

    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ status: 'cancelled', eventSnapshot: { code: 'GONE' } });
  });
});

describe('POST /api/bookings/:id/cancel', () => {
  const cancel = (id: Id, auth = user.auth) => request(app).post(`/api/bookings/${id}/cancel`).set(auth);

  it('cancels the booking, returns 200 and gives the seats back', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const { body } = await book(event._id, { tickets: 3 });

    const res = await cancel(body.booking.id);

    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({ status: 'cancelled', cancelReason: 'USER' });
    expect(res.body.booking.cancelledAt).toBeDefined();
    expect(await seatsOf(event._id)).toBe(10);
  });

  it('keeps the booking record (status changes, nothing is deleted)', async () => {
    const event = await createEvent();
    const { body } = await book(event._id, { tickets: 1 });
    await cancel(body.booking.id);

    expect(await Booking.findById(body.booking.id)).not.toBeNull();
  });

  it('rejects cancelling twice (409) and does not give seats back twice', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const { body } = await book(event._id, { tickets: 3 });
    await cancel(body.booking.id);

    const res = await cancel(body.booking.id);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ALREADY_CANCELLED');
    expect(await seatsOf(event._id)).toBe(10);
  });

  it('gives seats back only once when two cancels race', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const { body } = await book(event._id, { tickets: 3 });

    const results = await Promise.all([cancel(body.booking.id), cancel(body.booking.id)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await seatsOf(event._id)).toBe(10);
  });

  it("forbids cancelling someone else's booking (403)", async () => {
    const event = await createEvent();
    const { body } = await book(event._id, { tickets: 1 });
    const other = await createUser();

    const res = await cancel(body.booking.id, other.auth);
    expect(res.status).toBe(403);
  });

  it('rejects cancelling after the event has started (409)', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    const { body } = await book(event._id, { tickets: 1 });
    await Event.updateOne({ _id: event._id }, { dateTime: inDays(-1) }); // time passes...

    const res = await cancel(body.booking.id);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EVENT_STARTED');
  });

  it('returns 404 for a booking that does not exist', async () => {
    const res = await cancel(new mongoose.Types.ObjectId());
    expect(res.status).toBe(404);
  });

  it('returns 400 for an invalid id', async () => {
    const res = await cancel('not-an-id');
    expect(res.status).toBe(400);
  });
});
