import { describe, it, expect, beforeEach } from 'vitest';
import request, { type Response } from 'supertest';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { Event } from '../src/models/event.model.js';
import { Booking } from '../src/models/booking.model.js';
import { createUser, createEvent, eventInput, inDays, type TestUser } from './helpers.js';

let admin: TestUser;
let user: TestUser;

beforeEach(async () => {
  admin = await createUser({ role: 'admin' });
  user = await createUser();
});

describe('POST /api/events (admin)', () => {
  it('creates an event and returns 201', async () => {
    const input = eventInput({ code: 'cold-mum-27' });
    const res = await request(app).post('/api/events').set(admin.auth).send(input);

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      code: 'COLD-MUM-27', // uppercased
      name: input.name,
      venue: input.venue,
      category: 'concert',
      ticketPrice: 2500,
      seatsAvailable: 100,
    });
    expect(res.body.event.id).toBeDefined();
  });

  it('rejects a duplicate event code (409), case-insensitively', async () => {
    await request(app).post('/api/events').set(admin.auth).send(eventInput({ code: 'DUP-1' }));
    const res = await request(app).post('/api/events').set(admin.auth).send(eventInput({ code: 'dup-1' }));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Event code already exists');
  });

  it('rejects a date in the past (400)', async () => {
    const res = await request(app)
      .post('/api/events')
      .set(admin.auth)
      .send(eventInput({ dateTime: inDays(-1).toISOString() }));

    expect(res.status).toBe(400);
    expect(res.body.errors.dateTime).toBeDefined();
  });

  it.each([
    ['negative price', { ticketPrice: -1 }, 'ticketPrice'],
    ['price with 3 decimals', { ticketPrice: 10.555 }, 'ticketPrice'],
    ['negative seats', { seatsAvailable: -5 }, 'seatsAvailable'],
    ['fractional seats', { seatsAvailable: 2.5 }, 'seatsAvailable'],
    ['unknown category', { category: 'party' }, 'category'],
    ['bad code characters', { code: 'NO SPACES!' }, 'code'],
    ['too-short code', { code: 'AB' }, 'code'],
    ['missing name', { name: '' }, 'name'],
  ])('rejects %s (400)', async (_label, override, field) => {
    const res = await request(app).post('/api/events').set(admin.auth).send(eventInput(override));

    expect(res.status).toBe(400);
    expect(res.body.errors[field]).toBeDefined();
  });

  it('is forbidden for normal users (403)', async () => {
    const res = await request(app).post('/api/events').set(user.auth).send(eventInput());
    expect(res.status).toBe(403);
  });
});

describe('GET /api/events', () => {
  it('requires a token (401)', async () => {
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(401);
  });

  it('lists only upcoming events, soonest first', async () => {
    await createEvent({ code: 'LATER', dateTime: inDays(20).toISOString() });
    await createEvent({ code: 'PAST', dateTime: inDays(-2).toISOString() });
    await createEvent({ code: 'SOON', dateTime: inDays(2).toISOString() });

    const res = await request(app).get('/api/events').set(user.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((e: { code: string }) => e.code)).toEqual(['SOON', 'LATER']);
    expect(res.body.total).toBe(2);
  });

  it('paginates with page and limit', async () => {
    for (let i = 1; i <= 5; i += 1) {
      await createEvent({ code: `E-${i}`, dateTime: inDays(i).toISOString() });
    }
    const res = await request(app).get('/api/events?page=2&limit=2').set(user.auth);

    expect(res.status).toBe(200);
    expect(res.body.items.map((e: { code: string }) => e.code)).toEqual(['E-3', 'E-4']);
    expect(res.body).toMatchObject({ page: 2, limit: 2, total: 5, totalPages: 3 });
  });

  it('rejects an invalid limit (400)', async () => {
    const res = await request(app).get('/api/events?limit=0').set(user.auth);
    expect(res.status).toBe(400);
  });
});

describe('GET /api/events/search', () => {
  beforeEach(async () => {
    await createEvent({ code: 'COLD', name: 'Coldplay Live', venue: 'DY Patil Stadium', category: 'concert', ticketPrice: 5000, dateTime: inDays(10).toISOString() });
    await createEvent({ code: 'JSCONF', name: 'JSConf India', venue: 'Bangalore Convention Centre', category: 'conference', ticketPrice: 1500, dateTime: inDays(20).toISOString() });
    await createEvent({ code: 'IPL', name: 'IPL Final', venue: 'Wankhede Stadium', category: 'sports', ticketPrice: 3000, dateTime: inDays(40).toISOString() });
    await createEvent({ code: 'OLD', name: 'Old Coldplay Show', venue: 'DY Patil Stadium', category: 'concert', ticketPrice: 100, dateTime: inDays(-5).toISOString() });
  });

  const search = (qs: string) => request(app).get(`/api/events/search?${qs}`).set(user.auth);
  const codes = (res: Response) => res.body.items.map((e: { code: string }) => e.code);

  it('matches part of the name, ignoring case, and hides past events', async () => {
    const res = await search('name=coldplay');
    expect(res.status).toBe(200);
    expect(codes(res)).toEqual(['COLD']);
  });

  it('matches part of the venue', async () => {
    const res = await search('venue=stadium');
    expect(codes(res)).toEqual(['COLD', 'IPL']);
  });

  it('filters by category', async () => {
    const res = await search('category=conference');
    expect(codes(res)).toEqual(['JSCONF']);
  });

  it('filters by date range', async () => {
    const res = await search(`from=${inDays(15).toISOString()}&to=${inDays(30).toISOString()}`);
    expect(codes(res)).toEqual(['JSCONF']);
  });

  it('filters by price range', async () => {
    const res = await search('minPrice=2000&maxPrice=4000');
    expect(codes(res)).toEqual(['IPL']);
  });

  it('combines filters', async () => {
    const res = await search('venue=stadium&maxPrice=4000');
    expect(codes(res)).toEqual(['IPL']);
  });

  it('treats regex characters in the search text as plain text', async () => {
    const res = await search('name=.*');
    expect(res.status).toBe(200);
    expect(codes(res)).toEqual([]);
  });

  it('rejects from after to (400)', async () => {
    const res = await search(`from=${inDays(30).toISOString()}&to=${inDays(10).toISOString()}`);
    expect(res.status).toBe(400);
  });

  it('rejects minPrice above maxPrice (400)', async () => {
    const res = await search('minPrice=5000&maxPrice=100');
    expect(res.status).toBe(400);
  });

  it('rejects an unknown category (400)', async () => {
    const res = await search('category=party');
    expect(res.status).toBe(400);
  });

  it('requires a token (401)', async () => {
    const res = await request(app).get('/api/events/search?name=x');
    expect(res.status).toBe(401);
  });
});

describe('PUT /api/events/:id (admin)', () => {
  it('updates the given fields and returns 200', async () => {
    const event = await createEvent();
    const res = await request(app).put(`/api/events/${event._id}`).set(admin.auth).send({ ticketPrice: 3000, venue: 'NSCI Dome' });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({ ticketPrice: 3000, venue: 'NSCI Dome', code: event.code });
  });

  it('rejects changing the code to one that already exists (409)', async () => {
    await createEvent({ code: 'TAKEN' });
    const event = await createEvent({ code: 'MINE' });
    const res = await request(app).put(`/api/events/${event._id}`).set(admin.auth).send({ code: 'taken' });

    expect(res.status).toBe(409);
  });

  it('rejects a past date (400)', async () => {
    const event = await createEvent();
    const res = await request(app).put(`/api/events/${event._id}`).set(admin.auth).send({ dateTime: inDays(-1).toISOString() });
    expect(res.status).toBe(400);
  });

  it('rejects an empty body (400)', async () => {
    const event = await createEvent();
    const res = await request(app).put(`/api/events/${event._id}`).set(admin.auth).send({});
    expect(res.status).toBe(400);
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await request(app).put(`/api/events/${new mongoose.Types.ObjectId()}`).set(admin.auth).send({ name: 'X' });
    expect(res.status).toBe(404);
  });

  it('returns 400 for an invalid id', async () => {
    const res = await request(app).put('/api/events/not-an-id').set(admin.auth).send({ name: 'X' });
    expect(res.status).toBe(400);
  });

  it('is forbidden for normal users (403)', async () => {
    const event = await createEvent();
    const res = await request(app).put(`/api/events/${event._id}`).set(user.auth).send({ name: 'X' });
    expect(res.status).toBe(403);
  });
});

describe('DELETE /api/events/:id (admin)', () => {
  it('deletes the event and returns 204', async () => {
    const event = await createEvent();
    const res = await request(app).delete(`/api/events/${event._id}`).set(admin.auth);

    expect(res.status).toBe(204);
    expect(await Event.findById(event._id)).toBeNull();
  });

  it('cancels every confirmed booking of the deleted event', async () => {
    const event = await createEvent({ seatsAvailable: 10 });
    await request(app).post(`/api/events/${event._id}/book`).set(user.auth).send({ tickets: 2 });

    await request(app).delete(`/api/events/${event._id}`).set(admin.auth);
    const bookings = await Booking.find({ event: event._id });

    expect(bookings).toHaveLength(1);
    expect(bookings[0]).toMatchObject({ status: 'cancelled', cancelReason: 'EVENT_DELETED' });
  });

  it('returns 404 for an event that does not exist', async () => {
    const res = await request(app).delete(`/api/events/${new mongoose.Types.ObjectId()}`).set(admin.auth);
    expect(res.status).toBe(404);
  });

  it('is forbidden for normal users (403)', async () => {
    const event = await createEvent();
    const res = await request(app).delete(`/api/events/${event._id}`).set(user.auth);
    expect(res.status).toBe(403);
  });
});
