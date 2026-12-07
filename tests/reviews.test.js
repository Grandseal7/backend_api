// tests/reviews.test.js — отзывы и рейтинг (итоговый проект, ЛР14)
import request from 'supertest';
import app from '../src/app.js';
import { seed, tokenFor } from './helpers.js';

let d;
beforeEach(async () => { d = await seed(); });

const address = 'Астана, ул. Женис, 62';
const buy = (user, productId) =>
  request(app).post('/api/orders').set('Authorization', `Bearer ${tokenFor(user)}`)
    .send({ items: [{ productId, quantity: 1 }], address });
const review = (user, productId, body) =>
  request(app).post(`/api/products/${productId}/reviews`)
    .set('Authorization', `Bearer ${tokenFor(user)}`).send(body);

describe('POST /api/products/:id/reviews', () => {
  test('покупатель, который купил товар, оставляет отзыв — 201', async () => {
    await buy(d.buyer, d.honey.id);
    const res = await review(d.buyer, d.honey.id, { rating: 5, text: 'Очень вкусный мёд' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ rating: 5, text: 'Очень вкусный мёд', author: 'Айгерим' });
  });

  test('не покупал товар — 403', async () => {
    const res = await review(d.buyer, d.honey.id, { rating: 4, text: 'Не пробовал, но нравится' });
    expect(res.status).toBe(403);
  });

  test('заказ отменён — права на отзыв нет (403)', async () => {
    const created = await buy(d.buyer, d.honey.id);
    await request(app).post(`/api/orders/${created.body.id}/cancel`)
      .set('Authorization', `Bearer ${tokenFor(d.buyer)}`);
    const res = await review(d.buyer, d.honey.id, { rating: 5 });
    expect(res.status).toBe(403);
  });

  test('второй отзыв на тот же товар — 409', async () => {
    await buy(d.buyer, d.honey.id);
    await review(d.buyer, d.honey.id, { rating: 5 });
    const again = await review(d.buyer, d.honey.id, { rating: 1, text: 'Передумал' });
    expect(again.status).toBe(409);
    expect(again.body.error).toMatch(/уже оставили/);
  });

  test('неверные данные (оценка 6, текст 2000 символов) — 400', async () => {
    await buy(d.buyer, d.honey.id);
    const six = await review(d.buyer, d.honey.id, { rating: 6 });
    expect(six.status).toBe(400);
    expect(six.body.details[0]).toMatchObject({ field: 'rating', message: 'Оценка — от 1 до 5' });
    const long = await review(d.buyer, d.honey.id, { rating: 5, text: 'а'.repeat(2000) });
    expect(long.status).toBe(400);
  });

  test('без токена — 401, несуществующий товар — 404', async () => {
    const guest = await request(app).post(`/api/products/${d.honey.id}/reviews`).send({ rating: 5 });
    expect(guest.status).toBe(401);
    const missing = await review(d.buyer, 999, { rating: 5 });
    expect(missing.status).toBe(404);
  });
});

describe('Рейтинг и список отзывов', () => {
  test('средний рейтинг и число отзывов видны в каталоге и в карточке товара', async () => {
    await buy(d.buyer, d.honey.id);
    await buy(d.buyer2, d.honey.id);
    await review(d.buyer, d.honey.id, { rating: 5 });
    await review(d.buyer2, d.honey.id, { rating: 4 });

    const one = await request(app).get(`/api/products/${d.honey.id}`);
    expect(one.body).toMatchObject({ rating: 4.5, reviews_count: 2 });

    const list = await request(app).get('/api/products');
    const potato = list.body.find((p) => p.id === d.potato.id);
    expect(potato).toMatchObject({ rating: null, reviews_count: 0 });
  });

  test('GET отзывов — публично, новые сверху, с именем автора', async () => {
    await buy(d.buyer, d.honey.id);
    await review(d.buyer, d.honey.id, { rating: 3, text: 'Нормально' });
    const res = await request(app).get(`/api/products/${d.honey.id}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ author: 'Айгерим', rating: 3, text: 'Нормально' });
  });
});

describe('DELETE /api/reviews/:id', () => {
  test('чужой отзыв удалить нельзя — 404; свой — 204', async () => {
    await buy(d.buyer, d.honey.id);
    const created = await review(d.buyer, d.honey.id, { rating: 2 });
    const foreign = await request(app).delete(`/api/reviews/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenFor(d.buyer2)}`);
    expect(foreign.status).toBe(404);
    const own = await request(app).delete(`/api/reviews/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenFor(d.buyer)}`);
    expect(own.status).toBe(204);
  });

  test('администратор может удалить любой отзыв', async () => {
    await buy(d.buyer, d.honey.id);
    const created = await review(d.buyer, d.honey.id, { rating: 1, text: 'Спам' });
    const res = await request(app).delete(`/api/reviews/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenFor(d.admin)}`);
    expect(res.status).toBe(204);
  });
});

describe('Мягкое удаление товара с заказами', () => {
  test('товар с заказами архивируется (204) и пропадает из каталога, заказ остаётся', async () => {
    await buy(d.buyer, d.potato.id);
    const del = await request(app).delete(`/api/products/${d.potato.id}`)
      .set('Authorization', `Bearer ${tokenFor(d.farmer)}`);
    expect(del.status).toBe(204);
    const list = await request(app).get('/api/products');
    expect(list.body.find((p) => p.id === d.potato.id)).toBeUndefined();
    const my = await request(app).get('/api/orders/my').set('Authorization', `Bearer ${tokenFor(d.buyer)}`);
    expect(my.body[0].items[0].name).toBe('Картофель молодой');
  });
});
