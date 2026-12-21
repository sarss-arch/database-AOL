// M1 – Kelola akun pengguna, khusus admin (F-03)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { updateSchemaOf, body, boolQuery, buildListQuery, created, definedEntries, email, ok, paginate, paramId } from '../utils/http.js';

const router = Router();
router.use(authorize('admin'));

const SELECT = `SELECT u.user_id, u.email, u.peran, u.produser_id, p.nama_produser, u.is_active, u.created_at, u.updated_at
                  FROM app_user u LEFT JOIN produser p ON p.produser_id = u.produser_id`;

const createSchema = z.object({
  email,
  password: z.string().min(8, 'Password minimal 8 karakter').max(72),
  peran: z.enum(['admin', 'produser', 'finance']),
  produser_id: z.coerce.number().int().positive().nullable().optional(),
});
const updateSchema = updateSchemaOf(createSchema, { is_active: z.boolean().optional() });

function checkProduserLink(peran, produserId) {
  if (peran === 'produser' && !produserId) throw badRequest('Akun produser wajib memilih produser_id');
  if (peran && peran !== 'produser' && produserId) throw badRequest('produser_id hanya untuk peran produser');
}

router.get('/', async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['u.email', 'p.nama_produser'],
    sortColumns: { email: 'u.email', peran: 'u.peran', created_at: 'u.created_at' },
    defaultSort: 'email',
    filters: { peran: { col: 'u.peran', schema: z.enum(['admin', 'produser', 'finance']) }, is_active: { col: 'u.is_active', schema: boolQuery } },
  });
  const { rows } = await query(
    `SELECT * FROM (${SELECT.replace('SELECT', 'SELECT COUNT(*) OVER() AS _total,')} ${q.whereSql} ${q.orderSql} ${q.limitSql}) x`,
    q.params,
  );
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

router.get('/:id', async (req, res) => {
  const { rows } = await query(`${SELECT} WHERE u.user_id = $1`, [paramId(req)]);
  if (!rows[0]) throw notFound('User');
  ok(res, rows[0]);
});

router.post('/', async (req, res) => {
  const d = body(createSchema, req);
  checkProduserLink(d.peran, d.produser_id);
  const hash = await bcrypt.hash(d.password, 10);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const { rows } = await c.query(
      `INSERT INTO app_user (email, password_hash, peran, produser_id) VALUES ($1, $2, $3, $4) RETURNING user_id`,
      [d.email, hash, d.peran, d.peran === 'produser' ? d.produser_id : null],
    );
    return (await c.query(`${SELECT} WHERE u.user_id = $1`, [rows[0].user_id])).rows[0];
  });
  created(res, row);
});

router.put('/:id', async (req, res) => {
  const id = paramId(req);
  const d = body(updateSchema, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const cur = (await c.query('SELECT peran, produser_id FROM app_user WHERE user_id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound('User');
    const peran = d.peran ?? cur.peran;
    let produserId = d.produser_id !== undefined ? d.produser_id : cur.produser_id;
    if (peran !== 'produser') produserId = null;
    checkProduserLink(peran, produserId);
    if (id === req.user.user_id && (d.is_active === false || (d.peran && d.peran !== 'admin'))) {
      throw badRequest('Tidak bisa menonaktifkan atau menurunkan peran akun sendiri');
    }

    const fields = { email: d.email, peran, produser_id: produserId, is_active: d.is_active };
    if (d.password) fields.password_hash = await bcrypt.hash(d.password, 10);
    const entries = definedEntries(fields);
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    await c.query(`UPDATE app_user SET ${sets} WHERE user_id = $1`, [id, ...entries.map(([, v]) => v)]);
    return (await c.query(`${SELECT} WHERE u.user_id = $1`, [id])).rows[0];
  });
  ok(res, row);
});

// Hapus = nonaktifkan (audit_log tetap menyimpan riwayat user)
router.delete('/:id', async (req, res) => {
  const id = paramId(req);
  if (id === req.user.user_id) throw badRequest('Tidak bisa menonaktifkan akun sendiri');
  const { rows } = await withTransaction(req.user.user_id, (c) =>
    c.query('UPDATE app_user SET is_active = false WHERE user_id = $1 RETURNING user_id, is_active', [id]));
  if (!rows[0]) throw notFound('User');
  ok(res, rows[0]);
});

export default router;
