// Оптовые заявки (форма «Оптовая заявка»): ЛР4 → ЛР5 (память) → ЛР6 (PostgreSQL) → ЛР7 (роли)
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateParams, validateQuery } from '../middleware/validate.js';
import { idParam, requestSchema, requestStatusSchema, requestListQuery } from '../validation/schemas.js';

const router = Router();
const adminOnly = [requireAuth, requireRole('admin')];

// GET /api/requests?status=new — заявки вместе с названием товара (персональные данные → admin)
router.get('/', adminOnly, validateQuery(requestListQuery), async (req, res) => {
  const params = [];
  let where = '';
  if (req.valid.status) {
    params.push(req.valid.status);
    where = 'WHERE r.status = $1';
  }
  const { rows } = await pool.query(
    `SELECT r.*, p.name AS product_name
       FROM requests r
       LEFT JOIN products p ON p.id = r.product_id
       ${where}
      ORDER BY r.created_at DESC, r.id DESC`,
    params,
  );
  res.json(rows);
});

// GET /api/requests/my — заявки текущего пользователя. Объявлен ДО /:id
router.get('/my', requireAuth, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.*, p.name AS product_name
       FROM requests r
       LEFT JOIN products p ON p.id = r.product_id
      WHERE r.user_id = $1
      ORDER BY r.created_at DESC, r.id DESC`,
    [req.user.id],
  );
  res.json(rows);
});

// POST /api/requests — новая заявка; оставить может и гость. Сервер не доверяет клиенту:
// проверка zod здесь + CHECK (quantity >= 10) в базе
router.post('/', optionalAuth, validate(requestSchema), async (req, res) => {
  const { product_id, name, email, phone, quantity, date, delivery_date, comment } = req.body;
  const { rows } = await pool.query(
    `INSERT INTO requests (product_id, user_id, name, email, phone, quantity, delivery_date, comment)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [product_id ?? null, req.user?.id ?? null, name, email, phone ?? null,
      quantity, date ?? delivery_date ?? null, comment ?? null],
  );
  res.status(201).json(rows[0]);
});

// PATCH /api/requests/3   { status: 'processing' }
router.patch('/:id', adminOnly, validateParams(idParam), validate(requestStatusSchema), async (req, res) => {
  const { rows } = await pool.query(
    'UPDATE requests SET status = $1 WHERE id = $2 RETURNING *',
    [req.body.status, req.ids.id],
  );
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Заявка не найдена' });
  }
  res.json(rows[0]);
});

export default router;
