// routes/farmers.js — фермеры: список, профиль с категориями, товары и отзывы о фермере (ЛР14)
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { auth, requireRole } from '../middleware/auth.js';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import {
  idParam, reviewIdParams, reviewSchema, farmerProductsQuery, farmerProfileSchema,
} from '../validation/schemas.js';

const router = Router();

// Рейтинг считаем подзапросами: JOIN с отзывами и товарами одновременно размножил бы строки
const STATS = `
  (SELECT count(*)::int FROM products p WHERE p.farmer_id = u.id AND NOT p.archived) AS "productsCount",
  (SELECT round(avg(r.rating), 1)::float FROM farmer_reviews r WHERE r.farmer_id = u.id) AS rating,
  (SELECT count(*)::int FROM farmer_reviews r WHERE r.farmer_id = u.id) AS "reviewsCount"`;

// Фермер с таким id есть? Покупатель или админ с этим id — тоже «нет»
async function isFarmer(id) {
  const { rowCount } = await pool.query("SELECT 1 FROM users WHERE id = $1 AND role = 'farmer'", [id]);
  return rowCount > 0;
}

// GET /api/farmers — все фермеры (без e-mail и пароля)
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.region, ${STATS}
       FROM users u
      WHERE u.role = 'farmer'
      ORDER BY u.name, u.id`,
  );
  res.json(rows);
});

// PUT /api/farmers/me — фермер меняет СВОЙ профиль. id — из токена, не из URL.
// Объявлен до /:id, иначе 'me' попал бы в проверку id
router.put('/me', auth, requireRole('farmer'), validate(farmerProfileSchema), async (req, res) => {
  const { bio, region } = req.body;
  const { rows: [farmer] } = await pool.query(
    `UPDATE users
        SET bio    = CASE WHEN $1::text IS NULL THEN bio    ELSE NULLIF($1, '') END,
            region = CASE WHEN $2::text IS NULL THEN region ELSE NULLIF($2, '') END
      WHERE id = $3
      RETURNING id, name, bio, region`,
    [bio ?? null, region ?? null, req.user.id],
  );
  if (!farmer) return res.status(404).json({ error: 'Фермер не найден' });
  res.json(farmer);
});

// GET /api/farmers/:id — профиль и категории, которые продаёт именно этот фермер
router.get('/:id', validateParams(idParam), async (req, res) => {
  const { id } = req.ids;
  const { rows: [farmer] } = await pool.query(
    `SELECT u.id, u.name, u.bio, u.region, u.created_at, ${STATS}
       FROM users u
      WHERE u.id = $1 AND u.role = 'farmer'`,
    [id],
  );
  if (!farmer) return res.status(404).json({ error: 'Фермер не найден' });

  const { rows: categories } = await pool.query(
    `SELECT category AS name, count(*)::int AS count
       FROM products
      WHERE farmer_id = $1 AND category IS NOT NULL AND NOT archived
      GROUP BY category
      ORDER BY category`,
    [id],
  );
  res.json({ ...farmer, categories });
});

// GET /api/farmers/:id/products?category=Мёд — товары фермера, по желанию одной категории
router.get('/:id/products', validateParams(idParam), validateQuery(farmerProductsQuery), async (req, res) => {
  const { id } = req.ids;
  if (!(await isFarmer(id))) return res.status(404).json({ error: 'Фермер не найден' });
  // категория попадает в SQL только параметром $2
  const { rows } = await pool.query(
    `SELECT id, name, category, price, unit, image, stock, farmer_id
       FROM products
      WHERE farmer_id = $1 AND NOT archived AND ($2::text IS NULL OR category = $2)
      ORDER BY name, id`,
    [id, req.valid.category ?? null],
  );
  res.json(rows);
});

// GET /api/farmers/:id/reviews — отзывы о фермере, новые сверху
router.get('/:id/reviews', validateParams(idParam), async (req, res) => {
  const { id } = req.ids;
  if (!(await isFarmer(id))) return res.status(404).json({ error: 'Фермер не найден' });
  const { rows } = await pool.query(
    `SELECT r.id, r.rating, r.text, r.created_at, r.buyer_id AS "buyerId", u.name AS author
       FROM farmer_reviews r
       JOIN users u ON u.id = r.buyer_id
      WHERE r.farmer_id = $1
      ORDER BY r.created_at DESC, r.id DESC`,
    [id],
  );
  res.json(rows);
});

// POST /api/farmers/:id/reviews { rating, text } — только тот, кто заказывал товары ЭТОГО фермера
router.post('/:id/reviews', auth, validateParams(idParam), validate(reviewSchema), async (req, res, next) => {
  const farmerId = req.ids.id;
  if (!(await isFarmer(farmerId))) return res.status(404).json({ error: 'Фермер не найден' });
  if (farmerId === req.user.id) return res.status(403).json({ error: 'Нельзя оставить отзыв о себе' });

  // отменённый заказ покупкой не считается
  const bought = await pool.query(
    `SELECT 1
       FROM orders o
       JOIN order_items i ON i.order_id = o.id
       JOIN products p ON p.id = i.product_id
      WHERE o.buyer_id = $1 AND p.farmer_id = $2 AND o.status <> 'cancelled'
      LIMIT 1`,
    [req.user.id, farmerId],
  );
  if (bought.rowCount === 0) {
    return res.status(403).json({ error: 'Отзыв может оставить только тот, кто покупал у этого фермера' });
  }

  try {
    const { rows: [review] } = await pool.query(
      `INSERT INTO farmer_reviews (farmer_id, buyer_id, rating, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, rating, text, created_at, buyer_id AS "buyerId"`,
      [farmerId, req.user.id, req.body.rating, req.body.text],
    );
    const { rows: [me] } = await pool.query('SELECT name FROM users WHERE id = $1', [req.user.id]);
    res.status(201).json({ ...review, author: me?.name ?? '' });
  } catch (err) {
    // «уже есть» ловит UNIQUE в базе, а не SELECT перед INSERT — так не пропустим гонку двух запросов
    if (err.code === '23505') return res.status(409).json({ error: 'Вы уже оставили отзыв об этом фермере' });
    next(err);
  }
});

// DELETE /api/farmers/:id/reviews/:reviewId — свой отзыв (админ — любой). Чужой = 404
router.delete('/:id/reviews/:reviewId', auth, validateParams(reviewIdParams), async (req, res) => {
  const { id, reviewId } = req.ids;
  const { rowCount } = await pool.query(
    `DELETE FROM farmer_reviews
      WHERE id = $1 AND farmer_id = $2 AND ($3::boolean OR buyer_id = $4)`,
    [reviewId, id, req.user.role === 'admin', req.user.id],
  );
  if (rowCount === 0) return res.status(404).json({ error: 'Отзыв не найден' });
  res.status(204).end();
});

export default router;
