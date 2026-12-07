-- 015_products_archived.sql — мягкое удаление товара (ЛР13, вопрос 9).
-- Товар, на который уже есть заказы, нельзя удалить физически (внешний ключ order_items),
-- поэтому его помечают archived = true и скрывают из каталога.
BEGIN;

ALTER TABLE products ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false;

COMMIT;
