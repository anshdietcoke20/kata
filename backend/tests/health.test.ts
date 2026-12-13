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

