// validation/schemas.js — zod-схемы входных данных (ЛР11, ЛР13, ЛР14)
import { z } from 'zod';

// '' из HTML-формы считаем «не передано»
const emptyToUndefined = (v) => (v === '' || v === null ? undefined : v);
const optionalText = (max) => z.preprocess(emptyToUndefined, z.string().trim().max(max).optional());

export const idParam = z.object({
  id: z.coerce.number({ invalid_type_error: 'id должен быть числом' }).int('id должен быть целым').positive('id должен быть больше 0'),
});

export const productIdParam = z.object({
  productId: z.coerce.number({ invalid_type_error: 'id должен быть числом' }).int().positive(),
});

// ---------- Пользователи ----------
export const registerSchema = z.object({
  name: z.string({ required_error: 'Укажите имя' }).trim()
    .min(2, 'Имя — не короче 2 символов').max(100, 'Имя — не длиннее 100 символов'),
  email: z.string({ required_error: 'Укажите e-mail' }).trim().toLowerCase()
    .email('Некорректный e-mail').max(254),
  password: z.string({ required_error: 'Укажите пароль' })
    .min(8, 'Пароль должен быть не короче 8 символов').max(72, 'Пароль — не длиннее 72 символов'),
  // role здесь НЕТ: лишние поля отбрасываются (защита от mass assignment)
});

export const loginSchema = z.object({
  email: z.string({ required_error: 'Укажите e-mail' }).trim().toLowerCase().min(1, 'Укажите e-mail'),
  password: z.string({ required_error: 'Укажите пароль' }).min(1, 'Укажите пароль'),
});

export const roleSchema = z.object({
  role: z.enum(['buyer', 'farmer', 'admin'], { errorMap: () => ({ message: 'Роль: buyer, farmer или admin' }) }),
});

// ---------- Товары ----------
export const productSchema = z.object({
  name: z.string({ required_error: 'Укажите название' }).trim()
    .min(1, 'Укажите название').max(200, 'Название — не длиннее 200 символов'),
  category: optionalText(100),
  price: z.coerce.number({ invalid_type_error: 'Цена должна быть числом' })
    .int('Цена — целое число тенге').positive('Цена должна быть больше 0').max(100_000_000),
  unit: z.preprocess(emptyToUndefined, z.string().trim().max(20).default('кг')),
  image: optionalText(500),
  description: optionalText(2000),
  stock: z.preprocess(emptyToUndefined, z.coerce.number({ invalid_type_error: 'Остаток должен быть числом' })
    .int('Остаток — целое число').min(0, 'Остаток не может быть отрицательным').max(1_000_000).default(0)),
});

export const stockSchema = z.object({
  stock: z.coerce.number({ invalid_type_error: 'Остаток должен быть числом' })
    .int('Остаток — целое число').min(0, 'Остаток не может быть отрицательным').max(1_000_000),
});

export const productListQuery = z.object({
  search: z.string().trim().max(50).optional(),
  q: z.string().trim().max(50).optional(),
  category: z.string().trim().max(100).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  // имя столбца нельзя передать параметром $1 — только «белый список»
  sort: z.enum(['price', '-price', 'name', '-name', 'created_at', '-created_at', 'rating', '-rating']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(100),
});

// ---------- Оптовые заявки ----------
export const requestSchema = z.object({
  product_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  name: z.string({ required_error: 'Поля name, email и quantity обязательны' }).trim()
    .min(1, 'Укажите имя или организацию').max(200),
  email: z.string({ required_error: 'Поля name, email и quantity обязательны' }).trim()
    .email('Некорректный e-mail').max(254),
  phone: optionalText(30),
  quantity: z.coerce.number({ invalid_type_error: 'Поля name, email и quantity обязательны' })
    .int('Объём — целое число').min(10, 'Минимальный объём заказа — 10 кг').max(1_000_000),
  date: z.preprocess(emptyToUndefined,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД').optional()),
  delivery_date: z.preprocess(emptyToUndefined,
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата в формате ГГГГ-ММ-ДД').optional()),
  comment: optionalText(1000),
});

export const requestStatusSchema = z.object({
  status: z.enum(['new', 'processing', 'done', 'cancelled'], {
    errorMap: () => ({ message: 'Статус: new, processing, done или cancelled' }),
  }),
});

export const requestListQuery = z.object({
  status: z.enum(['new', 'processing', 'done', 'cancelled']).optional(),
});

// ---------- Заказы (ЛР13) ----------
export const orderSchema = z.object({
  items: z.array(z.object({
    productId: z.number().int().positive(),
    quantity: z.number().int().min(1, 'Количество — не меньше 1').max(100, 'Не больше 100 штук одного товара'),
  })).min(1, 'Корзина пуста').max(50),
  address: z.string({ required_error: 'Укажите адрес доставки' }).trim()
    .min(5, 'Укажите адрес доставки').max(200),
});

// ---------- Фермеры (итоговый проект, ЛР14) ----------
export const farmerProductsQuery = z.object({
  category: z.string().trim().min(1).max(50, 'Категория — не длиннее 50 символов').optional(),
});

// Не переданное поле не меняется; пустая строка — очистить
export const farmerProfileSchema = z.object({
  bio: z.string().trim().max(1000, '«О себе» — не длиннее 1000 символов').optional(),
  region: z.string().trim().max(100, 'Регион — не длиннее 100 символов').optional(),
});

export const reviewIdParams = z.object({
  id: z.coerce.number().int().positive(),
  reviewId: z.coerce.number().int().positive(),
});

// ---------- Отзывы (итоговый проект, ЛР14) ----------
export const reviewSchema = z.object({
  rating: z.coerce.number({ invalid_type_error: 'Оценка должна быть числом' })
    .int('Оценка — целое число').min(1, 'Оценка — от 1 до 5').max(5, 'Оценка — от 1 до 5'),
  text: z.preprocess((v) => (v == null ? '' : v),
    z.string().trim().max(1000, 'Отзыв — не длиннее 1000 символов')),
});
