// routes/categories.js — категории каталога и число товаров в каждой
import { Router } from 'express';
import { pool } from '../db/pool.js';

const router = Router();

// GET /api/categories → [{ name, count }]
// Отдельной таблицы нет: список считается по товарам и всегда с ними совпадает
router.get('/', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT category AS name, count(*)::int AS count
       FROM products
      WHERE category IS NOT NULL AND NOT archived
      GROUP BY category
      ORDER BY category`,
  );
  res.json(rows);
});

export default router;
