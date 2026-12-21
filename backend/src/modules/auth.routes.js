// M1 – Autentikasi: login dan data user yang sedang login (F-01)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { body, ok } from '../utils/http.js';

const router = Router();

// Batasi percobaan login: 10 kali per 15 menit per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (req, res) => res.status(429).json({
    success: false,
    error: { code: 'TOO_MANY_REQUESTS', message: 'Terlalu banyak percobaan login, coba lagi 15 menit lagi' },
  }),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email wajib diisi'),
  password: z.string().min(1, 'Password wajib diisi'),
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = body(loginSchema, req);
  const { rows } = await query(
    `SELECT u.user_id, u.email, u.password_hash, u.peran, u.produser_id, u.is_active, p.nama_produser
       FROM app_user u LEFT JOIN produser p ON p.produser_id = u.produser_id
      WHERE lower(u.email) = $1`,
    [email],
  );
  const user = rows[0];
  // Pesan sama untuk email salah / password salah (M1)
  const valid = user && user.is_active && (await bcrypt.compare(password, user.password_hash));
  if (!valid) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');

  const token = signToken(user);
  ok(res, {
    token,
    user: { user_id: user.user_id, email: user.email, peran: user.peran, produser_id: user.produser_id, nama_produser: user.nama_produser },
  });
});

router.get('/me', authenticate, async (req, res) => {
  const { rows } = await query(
    `SELECT u.user_id, u.email, u.peran, u.produser_id, p.nama_produser, u.is_active, u.created_at
       FROM app_user u LEFT JOIN produser p ON p.produser_id = u.produser_id
      WHERE u.user_id = $1`,
    [req.user.user_id],
  );
  if (!rows[0]) throw notFound('User');
  ok(res, rows[0]);
});

export default router;
