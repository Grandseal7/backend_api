// tests/helpers.js — общие функции для тестов (ЛР8, ЛР13, ЛР14)
import { readFileSync } from 'node:fs';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import app from '../app.js';
import { pool } from '../db/pool.js';

// Уникальный e-mail: тесты можно запускать сколько угодно раз без 409
export function uniqueEmail(prefix = 'user') {
  return `${prefix}${Date.now()}${Math.floor(Math.random() * 100000)}@test.kz`;
}

// Токен «как от сервера» — подписан тем же секретом (payload как в routes/auth.js)
export const tokenFor = (user) =>
  jwt.sign({ sub: String(user.id), role: user.role }, process.env.JWT_SECRET);

export const bearer = (user) => `Bearer ${tokenFor(user)}`;

function assertTestDb() {
  // защита от катастрофы: TRUNCATE на продакшен-базе стёр бы всех пользователей
  if (!String(process.env.DATABASE_URL).includes('test')) {
    throw new Error('seed() — только для тестовой базы');
  }
}

async function truncateAll() {
  assertTestDb();
  await pool.query(
    'TRUNCATE farmer_reviews, reviews, order_items, orders, requests, products, users RESTART IDENTITY CASCADE',
  );
}

async function insertUser(name, email, role, password = '-') {
  const hash = password === '-' ? '-' : await bcrypt.hash(password, 4);
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, role',
    [name, email, hash, role],
  );
  return user;
}

// Базовые данные «как после db:init»: админ и фермер из .env.test + каталог из data/db.json.
// Каждый файл тестов вызывает её сам — и не зависит от порядка запуска файлов
export async function seedBase() {
  await truncateAll();
  const admin = await insertUser('Администратор', process.env.ADMIN_EMAIL.toLowerCase(), 'admin',
    process.env.ADMIN_PASSWORD);
  const farmer = await insertUser('КХ «Береке»', (process.env.FARMER_EMAIL || 'farmer@test.kz').toLowerCase(),
    'farmer', process.env.FARMER_PASSWORD || 'Farmer12345');
  const { products } = JSON.parse(readFileSync(new URL('../data/db.json', import.meta.url), 'utf-8'));
  for (const p of products) {
    await pool.query(
      `INSERT INTO products (name, category, price, unit, image, stock, farmer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [p.name, p.category, p.price, p.unit, p.image, p.stock, farmer.id],
    );
  }
  return { admin, farmer };
}

// Данные для тестов заказов и отзывов (ЛР13): пароль не нужен — токен подписываем сами
export async function seed() {
  await truncateAll();
  const farmer = await insertUser('Ержан', 'farmer@test.kz', 'farmer');
  const farmer2 = await insertUser('Асель', 'farmer2@test.kz', 'farmer');
  const buyer = await insertUser('Айгерим', 'buyer@test.kz', 'buyer');
  const buyer2 = await insertUser('Данияр', 'buyer2@test.kz', 'buyer');
  const admin = await insertUser('Админ', 'admin@test.kz', 'admin');
  const { rows: [honey] } = await pool.query(
    "INSERT INTO products (name, price, category, farmer_id, stock) VALUES ('Мёд гречишный', 3500, 'Мёд', $1, 10) RETURNING id",
    [farmer.id]);
  const { rows: [potato] } = await pool.query(
    "INSERT INTO products (name, price, category, farmer_id, stock) VALUES ('Картофель молодой', 250, 'Овощи', $1, 1) RETURNING id",
    [farmer.id]);
  const { rows: [milk] } = await pool.query(
    "INSERT INTO products (name, price, category, farmer_id, stock) VALUES ('Молоко', 600, 'Молочные продукты', $1, 5) RETURNING id",
    [farmer2.id]);
  return { farmer, farmer2, buyer, buyer2, admin, honey, potato, milk };
}

export const stockOf = async (id) =>
  (await pool.query('SELECT stock FROM products WHERE id = $1', [id])).rows[0].stock;

export const ordersCount = async () =>
  Number((await pool.query('SELECT count(*) FROM orders')).rows[0].count);

// Регистрирует нового покупателя и возвращает его токен
export async function getUserToken() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Тестовый покупатель', email: uniqueEmail(), password: 'qwerty123' });
  return res.body.token;
}

// Входит администратором (данные из .env.test) и возвращает токен
export async function getAdminToken() {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD });
  return res.body.token;
}

export async function getFarmerToken() {
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: process.env.FARMER_EMAIL || 'farmer@test.kz', password: process.env.FARMER_PASSWORD || 'Farmer12345' });
  return res.body.token;
}
