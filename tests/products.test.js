import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../src/app.js';
import { seedBase } from './helpers.js';

beforeAll(async () => {
  await seedBase();
});

describe('Каталог: публичный доступ', () => {
  it('GET /api/products возвращает непустой список', async () => {
    // Act: выполняем действие — отправляем запрос
    const res = await request(app).get('/api/products');

    // Assert: проверяем результат
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('у товара есть id, name, price и stock', async () => {
    const res = await request(app).get('/api/products');
    const product = res.body[0];

    expect(product).toHaveProperty('id');
    expect(product).toHaveProperty('name');
    expect(product).toHaveProperty('price');
    expect(product).toHaveProperty('stock');
    expect(typeof product.price).toBe('number');
  });

  it('несуществующий товар — 404', async () => {
    const res = await request(app).get('/api/products/999999');
    expect(res.status).toBe(404);
  });

  it('GET /api/products/:id возвращает тот же товар, что в списке', async () => {
    const list = await request(app).get('/api/products');
    const first = list.body[0];
    const res = await request(app).get(`/api/products/${first.id}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe(first.name);
  });

  it('поиск ?search=мол без учёта регистра', async () => {
    const res = await request(app).get(`/api/products?search=${encodeURIComponent('МОЛ')}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    for (const p of res.body) expect(p.name.toLowerCase()).toContain('мол');
  });

  it('SQL-инъекция в поиске не срабатывает', async () => {
    const res = await request(app).get(`/api/products?search=${encodeURIComponent("zzz' OR 1=1 --")}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('фильтр maxPrice и сортировка -price', async () => {
    const res = await request(app).get('/api/products?maxPrice=1000&sort=-price');
    expect(res.status).toBe(200);
    const prices = res.body.map((p) => p.price);
    expect(prices.every((p) => p <= 1000)).toBe(true);
    expect([...prices].sort((a, b) => b - a)).toEqual(prices);
  });

  it('недопустимая сортировка — 400 (белый список)', async () => {
    const res = await request(app).get('/api/products?sort=password_hash');
    expect(res.status).toBe(400);
  });

  it('id не число — 400, а не 500', async () => {
    const res = await request(app).get('/api/products/abc');
    expect(res.status).toBe(400);
  });

  it('GET /api/products/stats — количество и средняя цена', async () => {
    const res = await request(app).get('/api/products/stats');
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
    expect(res.body.avg_price).toBeGreaterThan(0);
  });
});
