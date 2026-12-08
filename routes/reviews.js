// Отзывы и рейтинг товара — фича итогового проекта (ЛР14, миграция 014)
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { auth } from '../middleware/auth.js';
import { validate, validateParams } from '../middleware/validate.js';
import { idParam, productIdParam, reviewSchema } from '../validation/schemas.js';

const router = Router();

// GET /api/products/:productId/reviews — отзывы о товаре (публично)
router.get('/products/:productId/reviews', validateParams(productIdParam), async (req, res) => {
  const { productId } = req.ids;
  const product = await pool.query('SELECT 1 FROM products WHERE id = $1 AND NOT archived', [productId]);
  if (product.rowCount === 0) return res.status(404).json({ error: 'Товар не найден' });
  const { rows } = await pool.query(
    `SELECT r.id, r.product_id AS "productId", r.buyer_id AS "buyerId", u.name AS author,
            r.rating, r.text, r.created_at
       FROM reviews r
       JOIN users u ON u.id = r.buyer_id
      WHERE r.product_id = $1
      ORDER BY r.created_at DESC, r.id DESC`,
    [productId],
  );
  res.json(rows);
});

// POST /api/products/:productId/reviews   { rating: 1..5, text }
// Оставить отзыв может только тот, у кого есть не отменённый заказ с этим товаром
router.post('/products/:productId/reviews', auth, validateParams(productIdParam), validate(reviewSchema),
  async (req, res, next) => {
    const { productId } = req.ids;
    const product = await pool.query('SELECT 1 FROM products WHERE id = $1 AND NOT archived', [productId]);
    if (product.rowCount === 0) return res.status(404).json({ error: 'Товар не найден' });

    const bought = await pool.query(
      `SELECT 1 FROM orders o
         JOIN order_items i ON i.order_id = o.id
        WHERE o.buyer_id = $1 AND i.product_id = $2 AND o.status <> 'cancelled'
        LIMIT 1`,
      [req.user.id, productId],
    );
    if (bought.rowCount === 0) {
      return res.status(403).json({ error: 'Отзыв может оставить только покупатель этого товара' });
    }

    try {
      const { rows: [review] } = await pool.query(
        `INSERT INTO reviews (product_id, buyer_id, rating, text)
         VALUES ($1, $2, $3, $4)
         RETURNING id, product_id AS "productId", buyer_id AS "buyerId", rating, text, created_at`,
        [productId, req.user.id, req.body.rating, req.body.text],
      );
      const { rows: [author] } = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
      res.status(201).json({ ...review, author: author?.name ?? '' });
    } catch (err) {
      // UNIQUE (product_id, buyer_id): надёжнее, чем SELECT перед INSERT — гонку не пропустит
      if (err.code === '23505') {
        return res.status(409).json({ error: 'Вы уже оставили отзыв на этот товар' });
      }
      next(err);
    }
  });

// DELETE /api/reviews/:id — удалить свой отзыв (админ — любой); чужой = 404
router.delete('/reviews/:id', auth, validateParams(idParam), async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM reviews WHERE id = $1 AND ($2::boolean OR buyer_id = $3)',
    [req.ids.id, req.user.role === 'admin', req.user.id],
  );
  if (rowCount === 0) return res.status(404).json({ error: 'Отзыв не найден' });
  res.status(204).end();
});

export default router;
