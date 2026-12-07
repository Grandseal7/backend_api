// validate(schema) — проверка тела запроса zod-схемой (ЛР11).
// Ответ при ошибке: 400 { error: 'первое сообщение', details: [{ field, message }] }
function toDetails(error) {
  return error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
}

// error — первое понятное сообщение, details — все ошибки по полям
function fail(res, error) {
  const details = toDetails(error);
  return res.status(400).json({ error: details[0]?.message || 'Ошибка валидации', details });
}

export const validate = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) {
    return fail(res, r.error);
  }
  req.body = r.data; // только проверенные поля: лишние (role, total, price...) отброшены
  next();
};

// Как validate, но для параметров строки запроса (?page=2&q=мёд).
// В Express 5 req.query только для чтения — кладём результат в req.valid
export const validateQuery = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.query);
  if (!r.success) {
    return fail(res, r.error);
  }
  req.valid = r.data;
  next();
};

// Для параметров пути (/:id)
export const validateParams = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.params);
  if (!r.success) {
    return fail(res, r.error);
  }
  req.ids = r.data;
  next();
};
