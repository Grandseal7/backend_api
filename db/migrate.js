// db/migrate.js — безопасная миграция (npm run db:migrate). Данные НЕ удаляет.
// Запускается при каждом старте сервера на Render: `npm run db:migrate && npm start`.
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { applyAll } from './runMigrations.js';

if (!process.env.DATABASE_URL) {
  console.error('Не задан DATABASE_URL');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function ensureUser(email, password, name, role) {
  if (!email || !password) return;
  const hash = await bcrypt.hash(password, 10);
  await client.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO NOTHING`,
    [name, email.trim().toLowerCase(), hash, role],
  );
}

async function migrate() {
  await client.connect();
  await applyAll(client);
  // Администратор (и демо-фермер): создаём, только если заданы данные и его ещё нет
  await ensureUser(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, 'Администратор', 'admin');
  await ensureUser(process.env.FARMER_EMAIL, process.env.FARMER_PASSWORD, 'КХ «Береке»', 'farmer');
  console.log('Миграция выполнена');
}

migrate()
  .catch((err) => {
    console.error('Миграция не удалась:', err.message);
    process.exitCode = 1;
  })
  .finally(() => client.end());
