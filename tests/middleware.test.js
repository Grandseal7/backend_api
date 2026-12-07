import { describe, it, expect, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { requireAuth, requireRole, optionalAuth } from '../src/middleware/auth.js';

// «Поддельный» объект ответа: запоминает, какие методы и с чем вызывали
function mockRes() {
  const res = {};
  res.status = vi.fn(() => res); // возвращает res, чтобы работало res.status(403).json(...)
  res.json = vi.fn(() => res);
  return res;
}

describe('requireRole', () => {
  it('пропускает нужную роль', () => {
    const req = { user: { id: 1, role: 'admin' } };
    const res = mockRes();
    const next = vi.fn();

    requireRole('admin')(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('другой роли отвечает 403 и не вызывает next', () => {
    const req = { user: { id: 2, role: 'buyer' } };
    const res = mockRes();
    const next = vi.fn();

    requireRole('admin')(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('принимает несколько ролей', () => {
    const next = vi.fn();
    requireRole('farmer', 'admin')({ user: { id: 3, role: 'farmer' } }, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('requireAuth', () => {
  it('без заголовка Authorization — 401', () => {
    const res = mockRes();
    const next = vi.fn();

    requireAuth({ headers: {} }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('с верным токеном заполняет req.user', () => {
    const token = jwt.sign({ sub: '7', role: 'buyer' }, process.env.JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = vi.fn();

    requireAuth(req, mockRes(), next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toEqual({ id: 7, role: 'buyer' });
  });

  it('истёкший токен — 401 и сообщение со словом «истёк»', () => {
    const token = jwt.sign(
      { sub: '7', role: 'buyer', exp: Math.floor(Date.now() / 1000) - 60 },
      process.env.JWT_SECRET,
    );
    const res = mockRes();
    const next = vi.fn();

    requireAuth({ headers: { authorization: `Bearer ${token}` } }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json.mock.calls[0][0].error).toMatch(/истёк/);
    expect(next).not.toHaveBeenCalled();
  });
});

describe('optionalAuth', () => {
  it('без токена пропускает гостя без req.user', () => {
    const req = { headers: {} };
    const next = vi.fn();
    optionalAuth(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.user).toBeUndefined();
  });
});
