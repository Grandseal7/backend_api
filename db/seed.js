// db/seed.js — npm run db:init: ПЕРЕСОЗДАТЬ все таблицы и залить демо-данные.
// Только для локальной базы, тестов и CI. На облачной базе — один раз и только с --force.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { applyAll, applyFile, RESET_FILE } from './runMigrations.js';

// --- Предохранитель: db:init УДАЛЯЕТ ВСЕ ТАБЛИЦЫ ---
const target = process.env.DATABASE_URL || '';
const isLocal = /localhost|127\.0\.0\.1/.test(target);
if (!target) {
  console.error('Не задан DATABASE_URL (.env)');
  process.exit(1);
}
if (!isLocal && !process.argv.includes('--force')) {
  console.error('Отказ: db:init запущен НЕ на локальной базе — все данные будут удалены.');
  console.error('Если база пустая и вы уверены: node db/seed.js --force');
  process.exit(1);
}

const { products } = JSON.parse(
  readFileSync(new URL('../data/db.json', import.meta.url), 'utf-8'),
);
const client = new pg.Client({ connectionString: target });

async function createUser(name, email, password, role) {
  const hash = await bcrypt.hash(String(password), 10);
  const { rows } = await client.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [name, String(email).trim().toLowerCase(), hash, role],
  );
  return rows[0].id;
}

async function seed() {
  await client.connect();
  await applyFile(client, RESET_FILE);            // 1. удаляем всё
  await applyAll(client, { log: () => {} });      // 2. схема + миграции 013, 014, ...

  // 3. пользователи: администратор и демо-фермер (пароли — только хэши)
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@agromarket.kz';
  await createUser('Администратор', adminEmail, process.env.ADMIN_PASSWORD || 'Admin12345', 'admin');
  const farmerId = await createUser(
    'КХ «Береке»',
    process.env.FARMER_EMAIL || 'farmer@agro.kz',
    process.env.FARMER_PASSWORD || 'Farmer12345',
    'farmer',
  );
  // второй демо-фермер — чтобы на странице «Фермеры» было из кого выбрать (ЛР14)
  const farmer2Id = await createUser(
    'Ферма «Алтын Дала»',
    process.env.FARMER2_EMAIL || 'farmer2@agro.kz',
    process.env.FARMER_PASSWORD || 'Farmer12345',
    'farmer',
  );
  await client.query('UPDATE users SET bio = $1, region = $2 WHERE id = $3',
    ['Семейное хозяйство: мёд, овощи и молочные продукты без посредников.', 'Акмолинская область', farmerId]);
  await client.query('UPDATE users SET bio = $1, region = $2 WHERE id = $3',
    ['Зерновые и крупы с полей Северного Казахстана.', 'Северо-Казахстанская область', farmer2Id]);
  // 4. товары из data/db.json; id не переносим — номера раздаёт SERIAL
  for (const [i, p] of products.entries()) {
    await client.query(
      `INSERT INTO products (name, category, price, unit, image, stock, farmer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [p.name, p.category ?? null, Math.round(Number(p.price)), p.unit ?? 'кг',
        p.image ?? null, p.stock ?? 20, i % 3 === 2 ? farmer2Id : farmerId],
    );
  }
  console.log(`Готово: товаров — ${products.length}, админ — ${adminEmail}`);
}

seed()
  .catch((err) => {
    console.error('db:init не удался:', err.message);
    process.exitCode = 1;
  })
  .finally(() => client.end());
