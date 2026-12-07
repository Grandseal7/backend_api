-- 014_reviews.sql — отзывы и рейтинг товара (итоговый проект, ЛР14).
-- Совместима назад: только добавляет таблицу, ничего не удаляет и не переименовывает.
BEGIN;

CREATE TABLE IF NOT EXISTS reviews (
    id         serial PRIMARY KEY,
    product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    buyer_id   integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),   -- оценка 1..5 даже в обход API
    text       text NOT NULL DEFAULT '' CHECK (char_length(text) <= 1000),
    created_at timestamptz NOT NULL DEFAULT now()
);

-- один отзыв на товар от одного покупателя (UNIQUE срабатывает даже при гонке)
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_product_buyer_unique;
ALTER TABLE reviews ADD CONSTRAINT reviews_product_buyer_unique UNIQUE (product_id, buyer_id);

CREATE INDEX IF NOT EXISTS reviews_product_id_idx ON reviews (product_id);

COMMIT;
