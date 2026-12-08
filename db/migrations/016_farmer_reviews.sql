-- 016_farmer_reviews.sql — профиль фермера и отзывы о фермерах (итоговый проект, ЛР14).
-- Совместима назад: только добавляет колонки, таблицу и индексы — ничего не удаляет и не переименовывает.
-- Повторный запуск безопасен: IF NOT EXISTS и DROP CONSTRAINT IF EXISTS.
BEGIN;

-- «О себе» и регион фермера. NULL — не заполнено; старый код этих колонок просто не видит
ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS region text;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_bio_len;
ALTER TABLE users ADD CONSTRAINT users_bio_len CHECK (bio IS NULL OR char_length(bio) <= 1000);
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_region_len;
ALTER TABLE users ADD CONSTRAINT users_region_len CHECK (region IS NULL OR char_length(region) <= 100);

CREATE TABLE IF NOT EXISTS farmer_reviews (
    id         serial PRIMARY KEY,
    farmer_id  integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    buyer_id   integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating     smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),           -- 1..5 даже в обход API
    text       text NOT NULL DEFAULT '' CHECK (char_length(text) <= 1000),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (farmer_id, buyer_id),                                          -- один отзыв от покупателя
    CHECK (farmer_id <> buyer_id)                                          -- себя оценить нельзя
);

CREATE INDEX IF NOT EXISTS farmer_reviews_farmer_id_idx ON farmer_reviews (farmer_id);

COMMIT;
