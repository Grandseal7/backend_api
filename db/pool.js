// db/pool.js — пул соединений с PostgreSQL
import pg from 'pg';

// Тип DATE (код 1082) отдаём строкой 'YYYY-MM-DD', иначе дата «уезжает» из-за часового пояса
pg.types.setTypeParser(1082, (value) => value);

export const pool = new pg.Pool({
  // Локально и в CI — своя строка; на Render — строка от Neon (?sslmode=require)
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX) || 10,
  idleTimeoutMillis: 30_000,       // закрывать простаивающие соединения через 30 с
  connectionTimeoutMillis: 10_000, // спящая база Neon просыпается — подождём
});

// Облачная база может сама разорвать соединение. Без этого обработчика процесс упадёт
pool.on('error', (err) => {
  console.error('PostgreSQL: соединение потеряно —', err.message);
});
