// Управление пользователями — только администратор
import { Router } from 'express';
import { pool } from '../db/pool.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { validate, validateParams } from '../middleware/validate.js';
import { idParam, roleSchema } from '../validation/schemas.js';

const router = Router();
router.use(requireAuth, requireRole('admin'));

// GET /api/users
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY id',
  );
  res.json(rows);
});

// PATCH /api/users/:id/role   { role: 'farmer' } — так покупатель становится фермером
router.patch('/:id/role', validateParams(idParam), validate(roleSchema), async (req, res) => {
  const { rows } = await pool.query(
    'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, name, email, role',
    [req.body.role, req.ids.id],
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Пользователь не найден' });
  res.json(rows[0]);
});

export default router;
