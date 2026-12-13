import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('GET /beat', () => {
  it('responds 200 so load balancers know the API is alive', async () => {
    const res = await request(app).get('/beat');
    expect(res.status).toBe(200);
    expect(res.text).toBe('API is running');
  });
});

describe('error handling', () => {
  it('returns a JSON 404 for an unknown route', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });

  it('returns 400 for a body that is not valid JSON', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": broken');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('BAD_JSON');
  });
});
