import { describe, it, expect } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { createUser } from './helpers.js';

// GET /api/bookings/me is used as a sample protected route; POST /api/events as a sample admin route.
describe('authenticate middleware', () => {
  it('rejects a request without a token (401)', async () => {
    const res = await request(app).get('/api/bookings/me');
    expect(res.status).toBe(401);
  });

  it('rejects a malformed Authorization header (401)', async () => {
    const res = await request(app).get('/api/bookings/me').set('Authorization', 'Token abc');
    expect(res.status).toBe(401);
  });

  it('rejects a tampered token (401)', async () => {
    const res = await request(app).get('/api/bookings/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('rejects an expired token (401)', async () => {
    const { user } = await createUser();
    const expired = jwt.sign({ sub: user._id.toString() }, env.JWT_ACCESS_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });

  it('rejects a refresh token used as an access token (401)', async () => {
    const { user } = await createUser();
    const refresh = jwt.sign({ sub: user._id.toString() }, env.JWT_REFRESH_SECRET);
    const res = await request(app).get('/api/bookings/me').set('Authorization', `Bearer ${refresh}`);
    expect(res.status).toBe(401);
  });

  it('rejects a valid token whose user was deleted (401)', async () => {
    const { user, auth } = await createUser();
    await User.deleteOne({ _id: user._id });
    const res = await request(app).get('/api/bookings/me').set(auth);
    expect(res.status).toBe(401);
  });

  it('lets a valid token through', async () => {
    const { auth } = await createUser();
    const res = await request(app).get('/api/bookings/me').set(auth);
    expect(res.status).toBe(200);
  });
});

describe('requireAdmin middleware', () => {
  it('blocks a normal user from admin routes (403)', async () => {
    const { auth } = await createUser();
    const res = await request(app).post('/api/events').set(auth).send({});
    expect(res.status).toBe(403);
  });

  it('uses the role from the database, not from the token', async () => {
    // token claims admin, but the DB says user -> must be blocked
    const { user } = await createUser({ role: 'user' });
    const forged = jwt.sign({ sub: user._id.toString(), role: 'admin' }, env.JWT_ACCESS_SECRET);
    const res = await request(app).post('/api/events').set('Authorization', `Bearer ${forged}`).send({});
    expect(res.status).toBe(403);
  });

  it('lets an admin through (then validation runs -> 400 for an empty body)', async () => {
    const { auth } = await createUser({ role: 'admin' });
    const res = await request(app).post('/api/events').set(auth).send({});
    expect(res.status).toBe(400);
  });
});
