// tests/farmers.test.js — страница фермера и отзывы о фермерах (итоговый проект, ЛР14)
import request from 'supertest';
import app from '../app.js';
import { pool } from '../db/pool.js';
import { seed, bearer } from './helpers.js';

let d;
beforeEach(async () => { d = await seed(); });

const address = 'Астана, ул. Женис, 62';
const buy = (user, productId) => request(app).post('/api/orders')
  .set('Authorization', bearer(user)).send({ items: [{ productId, quantity: 1 }], address });
const review = (user, farmerId, body) => request(app).post(`/api/farmers/${farmerId}/reviews`)
  .set('Authorization', bearer(user)).send(body);
const reviewsInDb = async () => Number((await pool.query('SELECT count(*) FROM farmer_reviews')).rows[0].count);

describe('GET /api/farmers и профиль', () => {
  test('список — только фермеры, с числом товаров и без e-mail', async () => {
    const res = await request(app).get('/api/farmers');
    expect(res.status).toBe(200);
    expect(res.body.map((f) => f.name).sort()).toEqual(['Асель', 'Ержан']);
    const erzhan = res.body.find((f) => f.id === d.farmer.id);
    expect(erzhan).toMatchObject({ productsCount: 2, reviewsCount: 0, rating: null });
    expect(erzhan).not.toHaveProperty('email');
  });

  test('профиль содержит категории именно этого фермера и не раскрывает e-mail и пароль', async () => {
    const res = await request(app).get(`/api/farmers/${d.farmer.id}`);
    expect(res.status).toBe(200);
    expect(res.body.categories).toEqual([{ name: 'Мёд', count: 1 }, { name: 'Овощи', count: 1 }]);
    expect(res.body).not.toHaveProperty('email');
    expect(res.body).not.toHaveProperty('password_hash');
  });

  test('id покупателя или несуществующий — 404, «abc» — 400', async () => {
    expect((await request(app).get(`/api/farmers/${d.buyer.id}`)).status).toBe(404);
    expect((await request(app).get('/api/farmers/9999')).status).toBe(404);
    expect((await request(app).get('/api/farmers/abc')).status).toBe(400);
  });

  test('товары — только этого фермера, фильтр по категории', async () => {
    const all = await request(app).get(`/api/farmers/${d.farmer.id}/products`);
    expect(all.body.map((p) => p.name).sort()).toEqual(['Картофель молодой', 'Мёд гречишный']);
    const honey = await request(app).get(`/api/farmers/${d.farmer.id}/products`).query({ category: 'Мёд' });
    expect(honey.body.map((p) => p.name)).toEqual(['Мёд гречишный']);
  });

  test('категория-«инъекция» — пустой список, слишком длинная — 400 с details', async () => {
    const inj = await request(app).get(`/api/farmers/${d.farmer.id}/products`)
      .query({ category: "x' OR 1=1 --" });
    expect(inj.status).toBe(200);
    expect(inj.body).toEqual([]);
    const long = await request(app).get(`/api/farmers/${d.farmer.id}/products`)
      .query({ category: 'а'.repeat(51) });
    expect(long.status).toBe(400);
    expect(long.body.details[0].field).toBe('category');
  });

  test('GET /api/categories — категории каталога с количеством', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.status).toBe(200);
    expect(res.body).toContainEqual({ name: 'Мёд', count: 1 });
  });
});

describe('Отзывы о фермере', () => {
  test('покупатель с заказом оставляет отзыв, рейтинг пересчитывается', async () => {
    await buy(d.buyer, d.honey.id);
    const res = await review(d.buyer, d.farmer.id, { rating: 4, text: 'Вкусный мёд' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ rating: 4, author: 'Айгерим' });
    const farmer = await request(app).get(`/api/farmers/${d.farmer.id}`);
    expect(farmer.body).toMatchObject({ rating: 4, reviewsCount: 1 });
    const list = await request(app).get(`/api/farmers/${d.farmer.id}/reviews`);
    expect(list.body[0]).toMatchObject({ text: 'Вкусный мёд', author: 'Айгерим' });
  });

  test('чужое нельзя: заказ у ДРУГОГО фермера не даёт права на отзыв — 403, отзыв не создан', async () => {
    await buy(d.buyer, d.milk.id); // молоко — фермер Асель
    const res = await review(d.buyer, d.farmer.id, { rating: 5 });
    expect(res.status).toBe(403);
    expect(await reviewsInDb()).toBe(0);
  });

  test('отменённый заказ не считается покупкой — 403', async () => {
    const order = await buy(d.buyer, d.honey.id);
    await request(app).post(`/api/orders/${order.body.id}/cancel`).set('Authorization', bearer(d.buyer));
    expect((await review(d.buyer, d.farmer.id, { rating: 5 })).status).toBe(403);
  });

  test('фермер не может оценить сам себя — 403', async () => {
    expect((await review(d.farmer, d.farmer.id, { rating: 5 })).status).toBe(403);
  });

  test('второй отзыв тому же фермеру — 409, в базе один', async () => {
    await buy(d.buyer, d.honey.id);
    await review(d.buyer, d.farmer.id, { rating: 5 });
    const again = await review(d.buyer, d.farmer.id, { rating: 1 });
    expect(again.status).toBe(409);
    expect(await reviewsInDb()).toBe(1);
  });

  test('неверные данные → 400: оценка 0, 6, 4.5, строкой; текст 1001 символ', async () => {
    await buy(d.buyer, d.honey.id);
    for (const body of [{ rating: 0 }, { rating: 6 }, { rating: 4.5 }, { rating: 'пять' },
      { rating: 5, text: 'а'.repeat(1001) }]) {
      const res = await review(d.buyer, d.farmer.id, body);
      expect(res.status).toBe(400);
      expect(res.body.details.length).toBeGreaterThan(0);
    }
    expect(await reviewsInDb()).toBe(0);
  });

  test('без токена — 401, несуществующий фермер — 404', async () => {
    expect((await request(app).post(`/api/farmers/${d.farmer.id}/reviews`).send({ rating: 5 })).status).toBe(401);
    expect((await review(d.buyer, 9999, { rating: 5 })).status).toBe(404);
  });

  test('база сама не пускает оценку 7 и второй отзыв — даже в обход API', async () => {
    await expect(pool.query('INSERT INTO farmer_reviews (farmer_id, buyer_id, rating) VALUES ($1, $2, 7)',
      [d.farmer.id, d.buyer.id])).rejects.toMatchObject({ code: '23514' });
    await pool.query('INSERT INTO farmer_reviews (farmer_id, buyer_id, rating) VALUES ($1, $2, 5)',
      [d.farmer.id, d.buyer.id]);
    await expect(pool.query('INSERT INTO farmer_reviews (farmer_id, buyer_id, rating) VALUES ($1, $2, 4)',
      [d.farmer.id, d.buyer.id])).rejects.toMatchObject({ code: '23505' });
  });

  test('автор удаляет свой отзыв; чужой — 404, отзыв остаётся', async () => {
    await buy(d.buyer, d.honey.id);
    const { body: r } = await review(d.buyer, d.farmer.id, { rating: 5 });
    const url = `/api/farmers/${d.farmer.id}/reviews/${r.id}`;
    expect((await request(app).delete(url).set('Authorization', bearer(d.buyer2))).status).toBe(404);
    expect(await reviewsInDb()).toBe(1);
    expect((await request(app).delete(url).set('Authorization', bearer(d.buyer))).status).toBe(204);
    expect(await reviewsInDb()).toBe(0);
  });
});

describe('PUT /api/farmers/me', () => {
  test('фермер меняет только свой профиль; покупатель — 403', async () => {
    const res = await request(app).put('/api/farmers/me').set('Authorization', bearer(d.farmer))
      .send({ bio: 'Пасека под Щучинском', region: 'Акмолинская область' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: d.farmer.id, region: 'Акмолинская область' });
    const other = await request(app).get(`/api/farmers/${d.farmer2.id}`);
    expect(other.body.bio).toBeNull();
    const buyer = await request(app).put('/api/farmers/me').set('Authorization', bearer(d.buyer)).send({ bio: 'x' });
    expect(buyer.status).toBe(403);
  });

  test('слишком длинный регион — 400', async () => {
    const res = await request(app).put('/api/farmers/me').set('Authorization', bearer(d.farmer))
      .send({ region: 'р'.repeat(101) });
    expect(res.status).toBe(400);
  });
});
