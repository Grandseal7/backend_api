import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { seedBase, getUserToken, getAdminToken, getFarmerToken } from './helpers.js';

const newProduct = { name: 'Тестовый мёд', category: 'Мёд', price: 2500, unit: 'кг', stock: 5 };

let userToken;
let adminToken;
let farmerToken;

beforeAll(async () => {
  await seedBase();
  userToken = await getUserToken();
  adminToken = await getAdminToken();
  farmerToken = await getFarmerToken();
});

describe('Изменение каталога: только фермер и admin', () => {
  it('без токена — 401', async () => {
    const res = await request(app).post('/api/products').send(newProduct);
    expect(res.status).toBe(401);
  });

  it('покупатель — 403', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${userToken}`)
      .send(newProduct);
    expect(res.status).toBe(403);
  });

  it('токен, подписанный чужим ключом, — 401', async () => {
    // Тот же опыт, что с jwt.io в ЛР7: role = admin, но подпись не наша
    const fakeToken = jwt.sign({ sub: '1', role: 'admin' }, 'чужой-секрет');
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${fakeToken}`)
      .send(newProduct);
    expect(res.status).toBe(401);
  });

  it('цена -500 — 400 «Цена должна быть больше 0»', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...newProduct, price: -500 });
    expect(res.status).toBe(400);
    expect(res.body.details).toContainEqual({ field: 'price', message: 'Цена должна быть больше 0' });
  });

  it('админ: создать → изменить → удалить', async () => {
    const auth = `Bearer ${adminToken}`;

    const created = await request(app)
      .post('/api/products').set('Authorization', auth).send(newProduct);
    expect(created.status).toBe(201);
    const id = created.body.id;

    const updated = await request(app)
      .put(`/api/products/${id}`).set('Authorization', auth)
      .send({ ...newProduct, price: 2700 });
    expect(updated.status).toBe(200);
    expect(Number(updated.body.price)).toBe(2700);

    const deleted = await request(app)
      .delete(`/api/products/${id}`).set('Authorization', auth);
    expect(deleted.status).toBe(204);

    const missing = await request(app).get(`/api/products/${id}`);
    expect(missing.status).toBe(404);
  });

  it('покупатель не может удалить товар — 403', async () => {
    const res = await request(app)
      .delete('/api/products/1')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  it('фермер создаёт товар, владелец — он сам, а не тот, кто указан в теле', async () => {
    const res = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ ...newProduct, farmer_id: 999 });
    expect(res.status).toBe(201);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${farmerToken}`);
    expect(res.body.farmer_id).toBe(me.body.id);
  });

  it('чужое нельзя: фермер не меняет товар администратора — 404', async () => {
    const created = await request(app)
      .post('/api/products').set('Authorization', `Bearer ${adminToken}`).send(newProduct);
    const res = await request(app)
      .put(`/api/products/${created.body.id}`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ ...newProduct, price: 1 });
    expect(res.status).toBe(404);
    const stock = await request(app)
      .patch(`/api/products/${created.body.id}/stock`)
      .set('Authorization', `Bearer ${farmerToken}`)
      .send({ stock: 0 });
    expect(stock.status).toBe(404);
  });

  it('фермер видит свои товары в /api/products/mine', async () => {
    const res = await request(app).get('/api/products/mine').set('Authorization', `Bearer ${farmerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
  });
});

describe('Оптовые заявки', () => {
  it('гость может оставить заявку — 201', async () => {
    const res = await request(app)
      .post('/api/requests')
      .send({ name: 'Тест', email: 't@t.kz', quantity: 20, product_id: 1, date: '2026-12-31' });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('new');
    expect(res.body.delivery_date).toBe('2026-12-31');
  });

  it('объём меньше 10 кг — 400 с понятным сообщением', async () => {
    const res = await request(app)
      .post('/api/requests')
      .send({ name: 'Тест', email: 't@t.kz', quantity: 5 });
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('10 кг');
  });

  it('GET /api/requests: без токена — 401, покупатель — 403, админ — 200', async () => {
    expect((await request(app).get('/api/requests')).status).toBe(401);
    const asUser = await request(app).get('/api/requests').set('Authorization', `Bearer ${userToken}`);
    expect(asUser.status).toBe(403);
    const asAdmin = await request(app).get('/api/requests').set('Authorization', `Bearer ${adminToken}`);
    expect(asAdmin.status).toBe(200);
    expect(Array.isArray(asAdmin.body)).toBe(true);
    expect(asAdmin.body[0]).toHaveProperty('product_name');
  });

  it('PATCH статуса: processing — 200, lost — 400, чужой id — 404', async () => {
    const auth = `Bearer ${adminToken}`;
    const created = await request(app)
      .post('/api/requests').send({ name: 'Тест', email: 't@t.kz', quantity: 15 });
    const ok = await request(app).patch(`/api/requests/${created.body.id}`)
      .set('Authorization', auth).send({ status: 'processing' });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe('processing');
    const bad = await request(app).patch(`/api/requests/${created.body.id}`)
      .set('Authorization', auth).send({ status: 'lost' });
    expect(bad.status).toBe(400);
    const missing = await request(app).patch('/api/requests/999999')
      .set('Authorization', auth).send({ status: 'done' });
    expect(missing.status).toBe(404);
  });
});

describe('Управление ролями', () => {
  it('только админ меняет роль пользователя', async () => {
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${userToken}`);
    const asUser = await request(app).patch(`/api/users/${me.body.id}/role`)
      .set('Authorization', `Bearer ${userToken}`).send({ role: 'admin' });
    expect(asUser.status).toBe(403);
    const asAdmin = await request(app).patch(`/api/users/${me.body.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`).send({ role: 'farmer' });
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.role).toBe('farmer');
  });
});
