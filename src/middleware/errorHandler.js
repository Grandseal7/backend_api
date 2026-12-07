// Коды ошибок PostgreSQL, которые означают «клиент прислал плохие данные»
const PG_CLIENT_ERRORS = {
  '22P02': [400, 'Неверный формат значения'],          // 'abc' вместо числа
  '22003': [400, 'Число вне допустимого диапазона'],
  '23502': [400, 'Не заполнено обязательное поле'],     // NOT NULL
  '23503': [400, 'Связанная запись не найдена'],        // FOREIGN KEY
  '23505': [409, 'Такая запись уже существует'],        // UNIQUE
  '23514': [409, 'Значение не проходит проверку в БД'], // CHECK
};

// 4 параметра — так Express понимает, что это обработчик ошибок
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Ошибки express.json(): тело больше лимита или битый JSON
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Слишком большой запрос' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
  }
  // Наружу — только понятный текст, без имён таблиц и текста SQL
  if (PG_CLIENT_ERRORS[err.code]) {
    const [status, error] = PG_CLIENT_ERRORS[err.code];
    return res.status(status).json({ error });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(`[${req.method} ${req.originalUrl}]`, err); // в лог — всё
  }
  const isProd = process.env.NODE_ENV === 'production';
  res.status(status).json({
    // для 5xx в продакшене — только общая фраза, stack trace клиенту не уходит
    error: status >= 500 && isProd ? 'Внутренняя ошибка сервера' : err.message,
  });
}
