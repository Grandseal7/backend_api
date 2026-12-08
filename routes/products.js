import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import { idParam, productSchema, productListQuery, stockSchema } from '../validation/schemas.js';

const router = Router();
// изменять каталог могут фермер (только свои товары) и администратор (любые)
const sellerOnly = [requireAuth, requireRole('farmer', 'admin')];

// Колонки товара + имя фермера + средний рейтинг и число отзывов (ЛР14)
const SELECT_PRODUCT = `
  SELECT p.id, p.name, p.category, p.price, p.unit, p.image, p.description,
         p.stock, p.farmer_id, u.name AS farmer, p.created_at,
         r.rating, COALESCE(r.reviews_count, 0) AS reviews_count
    FROM products p
    LEFT JOIN users u ON u.id = p.farmer_id
    LEFT JOIN (
      SELECT product_id,
             ROUND(AVG(rating)::numeric, 1)::float8 AS rating,
             COUNT(*)::int AS reviews_count
        FROM reviews
       GROUP BY product_id
    ) r ON r.product_id = p.id`;

// Белый список сортировки: в SQL попадает только значение из этого объекта
const SORTS = {
  price: 'p.price ASC, p.id',
  '-price': 'p.price DESC, p.id',
  name: 'p.name ASC, p.id',
  '-name': 'p.name DESC, p.id',
  created_at: 'p.created_at ASC, p.id',
  '-created_at': 'p.created_at DESC, p.id',
  rating: 'r.rating ASC NULLS FIRST, p.id',
  '-rating': 'r.rating DESC NULLS LAST, p.id',
};

// GET /api/products?search=мол&category=Овощи&maxPrice=1000&sort=-price&page=1&limit=12
router.get('/', validateQuery(productListQuery), async (req, res) => {
  const { search, q, category, maxPrice, sort, page, limit } = req.valid;
  const params = [`%${search ?? q ?? ''}%`];
  let where = 'WHERE NOT p.archived AND p.name ILIKE $1';
  if (category) {
    params.push(category);
    where += ` AND p.category = $${params.length}`;
  }
  if (maxPrice !== undefined) {
    params.push(maxPrice);
    where += ` AND p.price <= $${params.length}`;
  }
  params.push(limit, (page - 1) * limit);
  const { rows } = await pool.query(
    `${SELECT_PRODUCT} ${where}
     ORDER BY ${SORTS[sort] ?? 'p.id'}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json(rows);
});

// GET /api/products/stats — статистика каталога. Объявлен ДО /:id, иначе 'stats' станет id
router.get('/stats', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS count, COALESCE(ROUND(AVG(price)), 0)::int AS avg_price
       FROM products WHERE NOT archived`,
  );
  res.json(rows[0]);
});

// GET /api/products/mine — товары текущего фермера (с нулевым остатком тоже)
router.get('/mine', sellerOnly, async (req, res) => {
  const { rows } = await pool.query(
    `${SELECT_PRODUCT} WHERE NOT p.archived AND p.farmer_id = $1 ORDER BY p.id`,
    [req.user.id],
  );
  res.json(rows);
});

// GET /api/products/2
router.get('/:id', validateParams(idParam), async (req, res) => {
  const { rows } = await pool.query(
    `${SELECT_PRODUCT} WHERE p.id = $1 AND NOT p.archived`,
    [req.ids.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }
  res.json(rows[0]);
});

// POST /api/products — новый товар; владелец — тот, кто вошёл (farmer_id из токена, не из тела)
router.post('/', sellerOnly, validate(productSchema), async (req, res) => {
  const { name, category, price, unit, image, description, stock } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO products (name, category, price, unit, image, description, stock, farmer_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [name, category ?? null, price, unit, image ?? null, description ?? null, stock, req.user.id],
  );
  res.status(201).json(rows[0]);
});

// PUT /api/products/5 — заменить товар целиком. Проверка владельца прямо в WHERE:
// нет зазора «прочитать → сравнить → изменить», чужой товар выглядит как несуществующий (404)
router.put('/:id', sellerOnly, validateParams(idParam), validate(productSchema), async (req, res) => {
  const { name, category, price, unit, image, description, stock } = req.body;
  const { rows } = await pool.query(
    `UPDATE products
        SET name = $1, category = $2, price = $3, unit = $4, image = $5, description = $6, stock = $7
      WHERE id = $8 AND NOT archived AND ($9::boolean OR farmer_id = $10)
      RETURNING *`,
    [name, category ?? null, price, unit, image ?? null, description ?? null, stock,
      req.ids.id, req.user.role === 'admin', req.user.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Товар не найден' });
  }
  res.json(rows[0]);
});

// PATCH /api/products/5/stock   { stock: 15 } — фермер меняет остаток своего товара
router.patch('/:id/stock', sellerOnly, validateParams(idParam), validate(stockSchema), async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE products SET stock = $1
      WHERE id = $2 AND NOT archived AND ($3::boolean OR farmer_id = $4)
      RETURNING id, stock`,
    [req.body.stock, req.ids.id, req.user.role === 'admin', req.user.id],
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Товар не найден' }); // нет или чужой
  res.json(rows[0]);
});

// DELETE /api/products/5 — удалить. Если на товар уже есть заказы (внешний ключ order_items),
// физически удалить нельзя — делаем мягкое удаление: archived = true, из каталога он пропадает
router.delete('/:id', sellerOnly, validateParams(idParam), async (req, res) => {
  const params = [req.ids.id, req.user.role === 'admin', req.user.id];
  const owned = 'id = $1 AND NOT archived AND ($2::boolean OR farmer_id = $3)';
  try {
    const { rowCount } = await pool.query(`DELETE FROM products WHERE ${owned}`, params);
    if (rowCount === 0) return res.status(404).json({ error: 'Товар не найден' });
  } catch (err) {
    if (err.code !== '23503') throw err;
    await pool.query(`UPDATE products SET archived = true WHERE ${owned}`, params);
  }
  res.status(204).end();
});

export default router;
