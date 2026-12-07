-- db/schema.sql — исходная схема «АгроМаркета» (ЛР6–ЛР11).
-- Скрипт НЕ удаляет данные: только создаёт недостающее, его можно запускать повторно.
-- Дальнейшие изменения схемы — только миграциями в db/migrations (013, 014, ...).

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'buyer'
                CHECK (role IN ('buyer', 'farmer', 'admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  name        TEXT    NOT NULL,
  category    TEXT,
  price       INTEGER NOT NULL CHECK (price >= 0),
  unit        TEXT    NOT NULL DEFAULT 'кг',
  image       TEXT,
  description TEXT,
  farmer_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS products_farmer_id_idx ON products (farmer_id);

-- Оптовые заявки (форма «Оптовая заявка», ЛР4–ЛР6). Не путать с заказами из корзины (ЛР13).
CREATE TABLE IF NOT EXISTS requests (
  id            SERIAL PRIMARY KEY,
  product_id    INTEGER REFERENCES products(id) ON DELETE SET NULL,
  user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL,
  phone         TEXT,
  quantity      INTEGER NOT NULL CHECK (quantity >= 10),
  delivery_date DATE,
  comment       TEXT,
  status        TEXT    NOT NULL DEFAULT 'new'
                CHECK (status IN ('new', 'processing', 'done', 'cancelled')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
