-- db/reset.sql — ОПАСНО: удаляет все таблицы. Используется только db/seed.js (npm run db:init).
DROP TABLE IF EXISTS schema_migrations CASCADE;
DROP TABLE IF EXISTS farmer_reviews CASCADE;
DROP TABLE IF EXISTS reviews CASCADE;
DROP TABLE IF EXISTS order_items CASCADE;
DROP TABLE IF EXISTS orders CASCADE;
DROP TABLE IF EXISTS requests CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS users CASCADE;
