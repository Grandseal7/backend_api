# АгроМаркет API

![CI](https://github.com/Grandseal7/backend_api/actions/workflows/ci.yml/badge.svg)

REST API интернет-магазина фермерских продуктов «АгроМаркет»: Node.js + Express 5 + PostgreSQL.
Клиент (React) — в репозитории [Grandseal7/frontend_react](https://github.com/Grandseal7/frontend_react).

**Выполнил: Salimzhan Galymbek. Почта: galym.salimzhan@gmail.com**

---

## Возможности

- каталог товаров с поиском, фильтрами, сортировкой и пагинацией;
- регистрация и вход (bcrypt + JWT), роли `buyer` / `farmer` / `admin`;
- фермер управляет своими товарами и остатками, видит заказы на свои товары;
- оптовые заявки (форма «Оптовая заявка»);
- корзина и заказы: транзакция, `SELECT … FOR UPDATE`, отмена заказа с возвратом остатков (v1.1.0);
- **отзывы и рейтинг товара — только для покупателей этого товара (итоговый проект, v1.2.0)**;
- **страницы фермеров: список, профиль (регион, «о себе»), товары с фильтром по категории, отзывы и рейтинг фермера**;
- справочник категорий с количеством товаров;
- защита: zod-валидация, параметризованный SQL, helmet, rate limit, CORS-белый список, проверка владельца в SQL;
- тесты Vitest + Supertest, CI с PostgreSQL и всеми миграциями, CD на Render со smoke-тестом.

## Структура

```text
agromarket-api/
├── app.js                       # Express-приложение без listen (для тестов)
├── server.js                    # запуск, проверка окружения, SIGTERM
├── data/db.json                 # начальные товары (перенесены из json-server, ЛР2–ЛР5)
├── db/
│   ├── pool.js                  # пул pg
│   ├── schema.sql               # исходная схема (IF NOT EXISTS, данные не трогает)
│   ├── reset.sql                # DROP всех таблиц — только для db:init
│   ├── migrations/              # 013_orders, 014_reviews, 015_products_archived, 016_farmer_reviews
│   ├── runMigrations.js         # общая логика применения миграций (таблица schema_migrations)
│   ├── seed.js                  # npm run db:init — пересоздать базу + демо-данные (с предохранителем)
│   ├── migrate.js               # npm run db:migrate — безопасная миграция (старт на Render)
│   └── seed_stock.sql           # остатки для базы разработки
├── middleware/                  # auth, validate, logger, errorHandler
├── routes/                      # auth, users, products, reviews, requests, orders, farmers, categories
├── validation/schemas.js        # zod-схемы
├── scripts/
│   ├── migrate.js               # node scripts/migrate.js [файл.sql]
│   └── smoke.js                 # smoke-тест продакшена
├── tests/                       # Vitest + Supertest
├── postman/agromarket.postman_collection.json
└── .github/                     # CI/CD и шаблон PR
```

## Запуск локально

1. Установить PostgreSQL 16/17, создать базы `agromarket` и `agromarket_test`:
   ```sql
   CREATE DATABASE agromarket;
   CREATE DATABASE agromarket_test;
   ```
2. `cp .env.example .env` — указать пароль от базы и свой `JWT_SECRET`
   (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. `cp .env.test.example .env.test` — то же, но база `agromarket_test`.
4. `npm install`
5. `npm run db:init` — создать таблицы, применить миграции, залить товары, админа и демо-фермера.
6. `npm run dev` → http://localhost:3000/api/health

### Переменные окружения

| Переменная | Назначение |
|---|---|
| `PORT` | порт (на Render задаётся автоматически) |
| `NODE_ENV` | `development` / `test` / `production` |
| `DATABASE_URL` | строка подключения PostgreSQL (для Neon — с `?sslmode=require`) |
| `CORS_ORIGIN` (или `CORS_ORIGINS`) | разрешённые адреса фронтенда через запятую, без `/` в конце |
| `JWT_SECRET` | случайная строка ≥ 32 символов, только в `.env` / панели хостинга |
| `JWT_EXPIRES_IN` | срок жизни токена, например `2h` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | администратор (создаётся `db:init` и `db:migrate`) |
| `FARMER_EMAIL` / `FARMER_PASSWORD` | демо-фермер (для E2E-сценария фермера) |
| `FARMER2_EMAIL` | второй демо-фермер (по умолчанию `farmer2@agro.kz`, пароль тот же) |

## Эндпоинты

| Метод | Путь | Доступ | Ответы |
|---|---|---|---|
| GET | `/api/health` | все | 200, 503 |
| GET | `/api/about` | все | 200 |
| POST | `/api/auth/register` | все | 201, 400, 409 |
| POST | `/api/auth/login` | все | 200, 400, 401, 429 |
| GET | `/api/auth/me` | токен | 200, 401 |
| GET | `/api/users` | admin | 200, 401, 403 |
| PATCH | `/api/users/:id/role` | admin | 200, 400, 401, 403, 404 |
| GET | `/api/products?search=&category=&maxPrice=&sort=&page=&limit=` | все | 200, 400 |
| GET | `/api/products/stats` | все | 200 |
| GET | `/api/products/mine` | farmer, admin | 200, 401, 403 |
| GET | `/api/products/:id` | все | 200, 400, 404 |
| POST | `/api/products` | farmer, admin | 201, 400, 401, 403 |
| PUT | `/api/products/:id` | владелец, admin | 200, 400, 401, 403, 404 |
| PATCH | `/api/products/:id/stock` | владелец, admin | 200, 400, 401, 403, 404 |
| DELETE | `/api/products/:id` | владелец, admin | 204, 401, 403, 404 |
| GET | `/api/requests?status=` | admin | 200, 401, 403 |
| GET | `/api/requests/my` | токен | 200, 401 |
| POST | `/api/requests` | все | 201, 400 |
| PATCH | `/api/requests/:id` | admin | 200, 400, 401, 403, 404 |
| POST | `/api/orders` | токен | 201, 400, 401, 404, 409 |
| GET | `/api/orders/my` | токен | 200, 401 |
| GET | `/api/orders/incoming` | farmer, admin | 200, 401, 403 |
| POST | `/api/orders/:id/cancel` | владелец заказа | 200, 401, 404, 409 |
| GET | `/api/products/:id/reviews` | все | 200, 404 |
| POST | `/api/products/:id/reviews` | купивший товар | 201, 400, 401, 403, 404, 409 |
| DELETE | `/api/reviews/:id` | автор, admin | 204, 401, 404 |
| GET | `/api/categories` | все | 200 |
| GET | `/api/farmers` | все | 200 |
| PUT | `/api/farmers/me` | farmer (только свой профиль) | 200, 400, 401, 403 |
| GET | `/api/farmers/:id` | все | 200, 400, 404 |
| GET | `/api/farmers/:id/products?category=` | все | 200, 400, 404 |
| GET | `/api/farmers/:id/reviews` | все | 200, 400, 404 |
| POST | `/api/farmers/:id/reviews` | покупатель товаров фермера | 201, 400, 401, 403, 404, 409 |
| DELETE | `/api/farmers/:id/reviews/:reviewId` | автор, admin | 204, 401, 404 |

> Оптовые заявки из ЛР5–ЛР6 переехали с `/api/orders` на `/api/requests` (таблица `requests`):
> с ЛР13 путь `/api/orders` и таблица `orders` заняты заказами из корзины.

## Заказы (v1.1.0)
- `POST /api/orders` — оформить заказ (транзакция, 409 при нехватке товара)
- `GET /api/orders/my`, `GET /api/orders/incoming` (фермер), `POST /api/orders/:id/cancel`
- Миграции: `node scripts/migrate.js db/migrations/<файл>.sql` (без аргумента — схема и все новые миграции)

## Отзывы и рейтинг (v1.2.0) — итоговый проект

**Зачем пользователю:** покупатель выбирает товар по опыту других покупателей, а фермер получает обратную связь.

**Критерии приёмки**
- [x] Оставить отзыв может только покупатель, у которого есть не отменённый заказ с этим товаром; иначе 403
- [x] Один отзыв на товар от одного покупателя: повтор → 409 «Вы уже оставили отзыв на этот товар»
- [x] Оценка — целое 1..5, текст ≤ 1000 символов; иначе 400 с `details`
- [x] Средний рейтинг (1 знак) и число отзывов видны в каталоге и на странице товара
- [x] Список отзывов публичный, новые сверху, с именем автора
- [x] Удалить отзыв может автор или администратор; чужой → 404
- [x] На странице товара: состояния загрузки, пустого списка и ошибки; форма — только вошедшим

**Схема БД (`014_reviews.sql`)**

| Таблица.колонка | Тип | Ограничение | Какое правило защищает |
|---|---|---|---|
| `reviews.rating` | `smallint` | `NOT NULL CHECK (rating BETWEEN 1 AND 5)` | оценка от 1 до 5 даже в обход API |
| `reviews.text` | `text` | `CHECK (char_length(text) <= 1000)` | длина отзыва |
| `reviews (product_id, buyer_id)` | — | `UNIQUE` | один отзыв на товар от покупателя (без гонки) |
| `reviews.product_id` | `integer` | `REFERENCES products ON DELETE CASCADE` | отзыв только на существующий товар |
| `reviews.buyer_id` | `integer` | `REFERENCES users ON DELETE CASCADE` | автор — существующий пользователь |

**API-контракт**

| Метод и путь | Кто может | Запрос | Успех | Ошибки |
|---|---|---|---|---|
| `GET /api/products/:id/reviews` | все | — | `200` массив `{ id, author, rating, text, created_at }` | `400`, `404` |
| `POST /api/products/:id/reviews` | купивший | `{ rating, text }` | `201` отзыв | `400`, `401`, `403`, `404`, `409` |
| `DELETE /api/reviews/:id` | автор, admin | — | `204` | `401`, `404` |
| `GET /api/products`, `/:id` | все | — | `rating`, `reviews_count` в каждом товаре | — |

## Фермеры и отзывы о фермерах

**Зачем пользователю:** покупатель видит, у кого покупает, смотрит все товары одного фермера по категориям и выбирает фермера по отзывам.

**Критерии приёмки**
- [x] `/api/farmers` — список фермеров с регионом, числом товаров, рейтингом и числом отзывов
- [x] `/api/farmers/:id` — профиль и категории, которые продаёт этот фермер; не фермер или нет такого → 404, `abc` → 400
- [x] `/api/farmers/:id/products?category=` — товары фермера, фильтр параметром (SQL-инъекция в `category` безопасна)
- [x] Отзыв о фермере оставляет только покупатель с не отменённым заказом его товара; о себе — 403; повтор — 409
- [x] Удалить отзыв может автор или администратор; чужой → 404
- [x] Фермер правит только свой профиль: `PUT /api/farmers/me`, id берётся из токена

**Схема БД (`016_farmer_reviews.sql`)**

| Таблица.колонка | Ограничение | Какое правило защищает |
|---|---|---|
| `users.bio`, `users.region` | `CHECK` длины ≤ 1000 / ≤ 100 | размер профиля даже в обход API |
| `farmer_reviews.rating` | `CHECK (rating BETWEEN 1 AND 5)` | оценка от 1 до 5 |
| `farmer_reviews (farmer_id, buyer_id)` | `UNIQUE` | один отзыв на фермера от покупателя (без гонки) |
| `farmer_reviews` | `CHECK (farmer_id <> buyer_id)` | нельзя хвалить самого себя |
| `farmer_reviews.farmer_id`, `buyer_id` | `REFERENCES users ON DELETE CASCADE` | только существующие пользователи |

## Тестирование

1. Создать базу `agromarket_test`, заполнить `.env.test` (в `DATABASE_URL` обязательно слово `test`).
2. `npm test` — все тесты, `npm run test:watch` — режим наблюдения, `npm run coverage` — покрытие.

| Файл | Что проверяет |
|---|---|
| `health.test.js` | health, 404 в JSON, битый JSON → 400, тело > 10 КБ → 413 |
| `products.test.js` | каталог, поиск, SQL-инъекция, фильтры, белый список сортировки, `/stats` |
| `auth.test.js` | регистрация, mass assignment, 409, нижний регистр e-mail, вход, `/me` |
| `access.test.js` | 401/403, поддельный JWT, CRUD админа, «чужое нельзя» для фермера, оптовые заявки, роли |
| `middleware.test.js` | unit-тесты `requireAuth`, `requireRole`, `optionalAuth` с mock-объектами |
| `rate-limit.test.js` | 6-я неудачная попытка входа → 429 |
| `orders.test.js` | транзакция, откат, цена из базы, гонка с `FOR UPDATE`, права, отмена |
| `reviews.test.js` | отзывы: 201/403/409/400/401/404, рейтинг, удаление, мягкое удаление товара |
| `farmers.test.js` | фермеры и категории: список, профиль, фильтр, отзывы о фермере (403/409/400/404), ограничения БД, `PUT /me` |

Каждый файл сам готовит данные (`seedBase()` / `seed()` в `tests/helpers.js`), поэтому тесты не зависят от порядка запуска.
Перед всеми тестами `globalSetup` проверяет, что база тестовая, и выполняет `db:init` + `db:migrate`.

Postman: `postman/agromarket.postman_collection.json` (переменные `baseUrl`, `adminEmail`, `adminPassword`; Runner проходит целиком повторно).

## Правила работы с Git
- Ветка `main` защищена: изменения — только через Pull Request.
- PR сливается после зелёного CI и одобрения ревьюера.
- Ветки: `feature/...`, `feat/...`, `fix/...`, `test/...`; коммиты по Conventional Commits: `feat`, `fix`, `test`, `refactor`, `docs`, `ci`, `chore`.

## Продакшен
- Frontend (Vercel): https://frontend-react-topaz-seven.vercel.app
- Backend (Render): https://agromarket-api-grandseal7.onrender.com/api/health
- База данных: Neon PostgreSQL (Frankfurt)
- CD: `.github/workflows/ci.yml` — `test` → `deploy` (Deploy Hook с `&ref=SHA`) → `smoke`
- Render: Build `npm ci --omit=dev`, Start `npm run db:migrate && npm start`
- Релиз: сначала миграция на Neon, потом код API, потом клиент, потом smoke.
- Откат: Render → Events → Rollback; в репозитории — `git revert <sha>` через PR. Миграции только добавляют, поэтому откат кода безопасен.

---

## Лабораторная 5 — ответы
- **Content-Type у res.send и res.json:** `res.send('строка')` → `text/html; charset=utf-8`, `res.json(...)` → `application/json; charset=utf-8`.
- **/abc до обработчика 404:** HTML-страница «Cannot GET /abc» со статусом 404; теперь — JSON `{ error }`.
- **Что происходит без next() в middleware:** запрос «висит»: цепочка обрывается, ни маршрут, ни 404 не вызываются, браузер ждёт ответа до таймаута.
- **Логгер после маршрутов:** запросы к `/api/products` не логируются — маршрут уже ответил и не вызвал `next()`, до логгера очередь не доходит; логируются только запросы, не попавшие ни в один маршрут.
- **Отправка формы без express.json():** `req.body` = `undefined`, сервер отвечает 400 «Поля name, email и quantity обязательны» — тело не разобрано.
- **CORS:** `localhost:5173` и `localhost:3000` — разные origin (порт входит в origin), браузер не отдаёт ответ коду страницы, пока сервер не пришлёт `Access-Control-Allow-Origin`.

## Лабораторная 6 — ответы
- **Ошибки из части 2:** `price -5` → `new row … violates check constraint "products_price_check"` (23514); без `name` → `null value in column "name" … violates not-null constraint` (23502); `product_id 9999` → `insert … violates foreign key constraint` (23503). API переводит их в понятные 400/409 без текста SQL.
- **SQL-инъекция:** при склейке строки `zzz' OR 1=1 --` вернул все товары, одна кавычка `'` давала 500 (синтаксическая ошибка SQL). С параметром `$1` первая строка возвращает `[]`, кавычка — тоже `[]` со статусом 200: значение передаётся как данные, а не как SQL.
- **Двойная защита quantity:** без JS-проверки сработал `CHECK (quantity >= 10)` — база не сохранила заявку, но ответ был менее понятным. Проверка в коде даёт понятное сообщение, CHECK в базе защищает данные даже при ошибке в коде или записи в обход API.
- **Что стало с заявкой после удаления товара:** заявка осталась, `product_id` стал `NULL` (`ON DELETE SET NULL`), `product_name` — `null`.

## Лабораторная 7 — ответы
- **Одинаковые ли хэши у двух пользователей с одним паролем:** нет — bcrypt добавляет случайную соль и хранит её в самом хэше.
- **Регистрация с "role": "admin":** роль в ответе `buyer` — роль из тела не читается (zod отбрасывает лишние поля, в `INSERT` роль не передаётся).
- **Почему подделанный на jwt.io токен не прошёл:** подпись считается от заголовка и payload с секретом `JWT_SECRET`; после изменения payload подпись не сходится, `jwt.verify` бросает ошибку → 401 «Недействительный токен».
- **Порча токена в localStorage:** `/api/auth/me` вернул 401, `apiFetch` удалил токен и пользователя — интерфейс показал гостя.
- **Почему спрятать кнопку в React недостаточно:** запрос можно отправить из консоли или Postman; настоящая защита — `requireAuth` + `requireRole` на сервере (ответ 403).

## Лабораторная 8 — ответы
- **Какие тесты упали, когда убрали защиту у POST:** «покупатель — 403» (получил 201) и «без токена — 401» (получил 500 — `req.user` не определён). Тесты сразу показывают дыру, которую иначе нашли бы пользователи.
- **Покрытие (Lines):** см. `npm run coverage` (~90 %). Непокрытые строки — ветки обработки 500 в `errorHandler` и `ROLLBACK` в `catch` транзакций: тест не может вызвать падение базы посередине транзакции без подмены пула.
- **Unit vs интеграционный тест:** unit-тест `requireRole` вызывает одну функцию с mock-объектами `req/res/next`, без Express и базы, за миллисекунды; `access.test.js` проходит всю цепочку HTTP → middleware → маршрут → PostgreSQL.
- **Логгер:** в тестах выключен (`NODE_ENV=test`), поэтому покрытие `logger.js` — 0 %, так задумано.
- **Code-review:** замечания — заполняются по итогам ревью напарника.

## Лабораторная 9 — ответы
- **trust proxy:** на Render все запросы приходят от балансировщика; без `trust proxy` `req.ip` у всех одинаковый, и 5 неудачных входов любого пользователя блокировали бы вход всем.
- **db:init и db:migrate:** `db:init` удаляет все таблицы — только для локальной базы/тестов/CI; предохранитель отказывает, если база не `localhost` и нет `--force`. `db:migrate` только создаёт недостающее и запускается при каждом старте на Render.
- **smoke.js и &ref=SHA:** smoke ждёт, пока `/api/health` ответит именно ожидаемой версией (первые 7 символов SHA), затем проверяет, что каталог непустой. `&ref=SHA` заставляет Render собрать тот коммит, который прошёл тесты, а не более новый.
- **Откат:** Render → Events → Rollback к предыдущему деплою; в `main` — `git revert`, т.к. он создаёт новый коммит и не переписывает историю (force-push в защищённую ветку запрещён).
- **Аудит:** HTTPS ✓, F5 без 404 (`vercel.json`) ✓, секретов в бандле нет ✓, CORS — конкретный origin ✓, 500 без деталей ✓, роли ✓, данные переживают рестарт ✓, работает с телефона ✓.

## Лабораторная 13 — ответы
- **Тест гонки без FOR UPDATE:** оба покупателя прочитали `stock = 1`; первый получил 201, второй — 409 «Значение не проходит проверку в БД» (на `UPDATE … stock - 1` сработал `CHECK (stock >= 0)` из миграции 013, а в консоли — ошибка 23514). Товар дважды не продан, но второй покупатель получил непонятную ошибку вместо «Недостаточно товара» со списком остатков; блокировка решает проблему корректно.
- **Почему цена хранится в order_items:** фермер может изменить цену, а сумма вчерашнего заказа должна остаться прежней. Так же фиксируют название, адрес, скидку на момент заказа.
- **Почему миграция до деплоя кода:** новый код без таблиц падает с `relation "orders" does not exist`, а старый код с новой схемой работает. Миграции только добавляют — откат кода безопасен.
- **Фича итогового проекта:** «Отзывы и рейтинг товара (только кто купил)», см. раздел выше.

## Лабораторная 14 — Definition of Done
- [x] Все критерии приёмки выполнены и проверены тестами
- [x] Миграция 014 совместима назад и применяется повторно без ошибок
- [x] Сервер: ≥ 3 теста, среди них «чужое нельзя» и «неверные данные → 400»
- [x] Клиент: ≥ 3 компонентных теста с MSW (успех, ошибка, пусто/загрузка) + 1 E2E
- [ ] CI зелёный в обоих репозиториях (проверить после push)
- [ ] PR одобрен напарником, замечания перекрёстного ревью закрыты
- [ ] Выпущено как v1.2.0, работает на продакшене, smoke зелёный
- [x] README обновлён (фича, эндпоинты, использование ИИ)


