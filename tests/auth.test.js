import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedBase, uniqueEmail, getUserToken } from './helpers.js';

beforeAll(async () => {
  await seedBase();
});

describe('POST /api/auth/register', () => {
  it('создаёт покупателя и возвращает токен', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Айгерим', email: uniqueEmail(), password: 'qwerty123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('buyer');
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  it('не даёт стать админом через тело запроса (mass assignment)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Хакер', email: uniqueEmail(), password: 'qwerty123', role: 'admin' });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('buyer');
  });

  it('повторный e-mail — 409', async () => {
    const body = { name: 'Дубль', email: uniqueEmail(), password: 'qwerty123' };
    await request(app).post('/api/auth/register').send(body); // первый раз — 201
    const res = await request(app).post('/api/auth/register').send(body);

    expect(res.status).toBe(409);
  });

  it('пароль 123 — 400 с details', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Коротыш', email: uniqueEmail(), password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.details[0]).toMatchObject({ field: 'password' });
  });

  it('некорректный e-mail — 400 «Некорректный e-mail»', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Без собаки', email: 'no-at-sign', password: 'qwerty123' });
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([{ field: 'email', message: 'Некорректный e-mail' }]);
  });

  it('e-mail сохраняется в нижнем регистре', async () => {
    const email = `Test${Date.now()}@Mail.KZ`;
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Регистр', email, password: 'qwerty123' });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe(email.toLowerCase());
  });
});

describe('POST /api/auth/login', () => {
  it('админ входит и получает JWT из трёх частей', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.token.split('.')).toHaveLength(3);
    expect(res.body.user.role).toBe('admin');
    expect(res.body.user).not.toHaveProperty('password_hash');
  });

  it('неверный пароль и чужой e-mail дают одинаковый ответ', async () => {
    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ email: process.env.ADMIN_EMAIL, password: 'не-тот-пароль' });
    const unknownEmail = await request(app)
      .post('/api/auth/login')
      .send({ email: uniqueEmail('nobody'), password: 'не-тот-пароль' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });
});

describe('GET /api/auth/me', () => {
  it('без токена — 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('с токеном покупателя — 200 и без password_hash', async () => {
    const token = await getUserToken();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.role).toBe('buyer');
    expect(res.body).not.toHaveProperty('password_hash');
  });
});
