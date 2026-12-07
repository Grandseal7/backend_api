// scripts/migrate.js — применить SQL-файл (или все миграции) к базе из DATABASE_URL
// Использование:
//   node scripts/migrate.js db/migrations/013_orders.sql   — один файл
//   node scripts/migrate.js                                 — схема + все новые миграции
import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';
import { applyAll } from '../db/runMigrations.js';

const file = process.argv[2];
if (!process.env.DATABASE_URL) {
  console.error('Нужна переменная DATABASE_URL (в .env)');
  process.exit(1);
}
if (file && !fs.existsSync(file)) {
  console.error('Файл не найден:', file);
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
console.log('База:', new URL(process.env.DATABASE_URL).host); // посмотрите, КУДА применяете
await client.connect();
try {
  if (file) {
    await client.query(fs.readFileSync(file, 'utf8'));
    console.log('Применено:', file);
  } else {
    await applyAll(client);
  }
} catch (err) {
  console.error('Ошибка миграции:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
