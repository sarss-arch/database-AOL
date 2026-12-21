import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { forbidden, unauthorized } from '../utils/httpError.js';

export function signToken(user) {
  return jwt.sign(
    { user_id: user.user_id, peran: user.peran, produser_id: user.produser_id ?? null },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn },
  );
}

/** Wajib login: membaca header Authorization: Bearer <token>. */
export function authenticate(req, res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.user = { user_id: payload.user_id, peran: payload.peran, produser_id: payload.produser_id };
    next();
  } catch (err) {
    next(unauthorized(err.name === 'TokenExpiredError' ? 'Sesi sudah berakhir, silakan login ulang' : 'Token tidak valid'));
  }
}

/** Batasi endpoint ke peran tertentu, mis. authorize('admin', 'finance'). */
export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.peran)) return next(forbidden());
    next();
  };
}
