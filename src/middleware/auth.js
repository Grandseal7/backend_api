import jwt from 'jsonwebtoken';

function readToken(req) {
  // Заголовок выглядит так:  Authorization: Bearer eyJhbGciOi...
  const header = req.headers?.authorization || '';
  const [type, token] = header.split(' ');
  return type === 'Bearer' && token ? token : null;
}

function toUser(payload) {
  return { id: Number(payload.sub ?? payload.id), role: payload.role };
}

// Пропускает дальше только запросы с действительным токеном
export function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Требуется вход в систему' });
  }
  try {
    // verify проверяет подпись и срок действия; при ошибке — исключение
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = toUser(payload);
    next();
  } catch (err) {
    const error = err.name === 'TokenExpiredError'
      ? 'Срок действия токена истёк, войдите снова'
      : 'Недействительный токен';
    return res.status(401).json({ error });
  }
}

// Короткое имя, как в ЛР13: router.post('/', auth, ...)
export const auth = requireAuth;

// Если токен есть и действителен — заполняет req.user, если нет — просто пропускает дальше
export function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (token) {
    try {
      req.user = toUser(jwt.verify(token, process.env.JWT_SECRET));
    } catch {
      // гостю с испорченным токеном разрешаем то же, что и гостю без токена
    }
  }
  next();
}

// Пропускает дальше только пользователей с нужной ролью. Используется ПОСЛЕ requireAuth.
// requireRole('admin') или requireRole('farmer', 'admin')
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Недостаточно прав' });
    }
    next();
  };
}
