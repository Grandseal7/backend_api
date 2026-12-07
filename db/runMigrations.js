// db/runMigrations.js — общая логика применения схемы и миграций.
// Используется в db/migrate.js (старт на Render), db/seed.js и scripts/migrate.js.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DB_DIR = path.dirname(fileURLToPath(import.meta.url));
export const SCHEMA_FILE = path.join(DB_DIR, 'schema.sql');
export const RESET_FILE = path.join(DB_DIR, 'reset.sql');
export const MIGRATIONS_DIR = path.join(DB_DIR, 'migrations');

// Файлы миграций по порядку номеров: 013_..., 014_..., 015_...
export function listMigrations() {
  return fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

export async function applyFile(client, file) {
  await client.query(fs.readFileSync(file, 'utf8'));
}

// Схема + все ещё не применённые миграции. Таблица schema_migrations помнит, что уже сделано
// (так работают Knex, Prisma Migrate, node-pg-migrate). Каждая миграция сама по себе
// повторяемая (IF NOT EXISTS), поэтому повторный запуск безопасен в любом случае.
export async function applyAll(client, { log = console.log } = {}) {
  await applyFile(client, SCHEMA_FILE);
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name       text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const { rows } = await client.query('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  const applied = [];
  for (const name of listMigrations()) {
    if (done.has(name)) continue;
    await applyFile(client, path.join(MIGRATIONS_DIR, name));
    await client.query(
      'INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT (name) DO NOTHING',
      [name],
    );
    applied.push(name);
  }
  log(applied.length ? `Применены миграции: ${applied.join(', ')}` : 'Новых миграций нет');
  return applied;
}
