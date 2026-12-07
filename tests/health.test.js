import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';

describe('GET /api/health', () => {
  it('отвечает 200', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
  });

  it('сообщает, что база доступна, и показывает версию', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('ok');
    expect(res.body.version).toBeTruthy();
  });
});

describe('Служебные маршруты', () => {
  it('неизвестный маршрут — 404 в JSON', async () => {
    const res = await request(app).get('/api/abc');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/не найден/);
  });

  it('битый JSON — 400, а не 500', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "a@a.kz",');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/JSON/);
  });

  it('тело больше 10 КБ — 413', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'x'.repeat(20_000), email: 'big@test.kz', password: 'qwerty123' });
    expect(res.status).toBe(413);
  });

  it('GET /api/about — автор проекта', async () => {
    const res = await request(app).get('/api/about');
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('АгроМаркет');
  });
});
