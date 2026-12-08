// app.js — Express-приложение БЕЗ запуска сервера (его импортируют тесты и server.js)
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { pool } from './db/pool.js';
import { logger } from './middleware/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import productsRouter from './routes/products.js';
import reviewsRouter from './routes/reviews.js';
import requestsRouter from './routes/requests.js';
import ordersRouter from './routes/orders.js';
import farmersRouter from './routes/farmers.js';
import categoriesRouter from './routes/categories.js';

const app = express();

// Версия = первые 7 символов коммита. Render сам кладёт SHA в RENDER_GIT_COMMIT
const VERSION = (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || 'local').slice(0, 7);

// На Render запрос приходит через прокси-балансировщик. Без этой строки req.ip — адрес
// прокси, и лимит попыток входа считал бы ВСЕХ пользователей одним человеком
app.set('trust proxy', 1);

app.use(helmet());

// CORS_ORIGIN (или CORS_ORIGINS) — один или несколько адресов через запятую, без / в конце:
// https://agromarket-login.vercel.app,http://localhost:5173
const allowedOrigins = (process.env.CORS_ORIGIN || process.env.CORS_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
app.use(cors({ origin: allowedOrigins }));

app.use(express.json({ limit: '10kb' }));

// В тестах лог каждого запроса только мешает читать результат
if (process.env.NODE_ENV !== 'test') {
  app.use(logger);
}

app.get('/', (req, res) => {
  res.send('АгроМаркет API работает');
});

// Health-check: «жив ли сервер и отвечает ли база?»
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'ok', version: VERSION, time: new Date().toISOString() });
  } catch {
    res.status(503).json({ status: 'error', db: 'unavailable', version: VERSION });
  }
});

app.get('/api/about', (req, res) => {
  res.json({
    name: 'АгроМаркет',
    version: '1.2.0',
    author: 'Salimzhan Galymbek',
    email: 'galym.salimzhan@gmail.com',
  });
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api', reviewsRouter);            // /api/products/:id/reviews и /api/reviews/:id
app.use('/api/products', productsRouter);
app.use('/api/requests', requestsRouter);  // оптовые заявки
app.use('/api/orders', ordersRouter);      // заказы из корзины
app.use('/api/farmers', farmersRouter);    // страница фермера и отзывы о фермерах (ЛР14)
app.use('/api/categories', categoriesRouter);

// Сюда доходят только запросы, которые не обработал ни один маршрут
app.use((req, res) => {
  res.status(404).json({ error: `Маршрут ${req.method} ${req.originalUrl} не найден` });
});

app.use(errorHandler); // обработчик ошибок — последним

export default app;
