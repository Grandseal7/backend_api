// tests/setup.js — перед каждым файлом тестов
import { afterAll } from 'vitest';
import { pool } from '../db/pool.js';

// После всех тестов файла закрываем подключения к базе, иначе процесс «зависнет»
afterAll(async () => {
  await pool.end();
});
