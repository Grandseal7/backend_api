import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedBase } from './helpers.js';

beforeAll(async () => {
  await seedBase();
});

describe('Ограничение попыток входа', () => {
  it('6-я неудачная попытка подряд — 429 с понятным сообщением', async () => {
    const body = { email: process.env.ADMIN_EMAIL, password: 'неверный-пароль' };
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post('/api/auth/login').send(body);
      expect(res.status).toBe(401);
    }
    const res = await request(app).post('/api/auth/login').send(body);
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/слишком много попыток/i);
  });
});
