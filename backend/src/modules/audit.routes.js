// M12 – Riwayat perubahan data (F-40, F-41), khusus admin
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { notFound } from '../utils/httpError.js';
import { buildListQuery, dateStr, idParam, ok, paginate, paramId } from '../utils/http.js';

const router = Router();
router.use(authorize('admin'));

router.get('/', async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['a.nama_tabel', 'u.email'],
    sortColumns: { waktu: 'a.waktu', nama_tabel: 'a.nama_tabel' },
    defaultSort: 'waktu',
    filters: {
      nama_tabel: { col: 'a.nama_tabel', schema: z.enum(['project', 'pembayaran', 'tagihan', 'project_crew']) },
      aksi: { col: 'a.aksi', schema: z.enum(['INSERT', 'UPDATE', 'DELETE']) },
      user_id: { col: 'a.user_id', schema: idParam },
      record_id: { col: 'a.record_id', schema: idParam },
      from: { col: 'a.waktu', op: '>=', schema: dateStr },
      to: { col: 'a.waktu', op: '<=', schema: dateStr.transform((d) => `${d} 23:59:59.999`) },
    },
  });
  // default terbaru dulu
  const orderSql = req.query.order ? q.orderSql : q.orderSql.replace('ASC', 'DESC');
  const { rows } = await query(
    `SELECT COUNT(*) OVER() AS _total, a.log_id, a.nama_tabel, a.aksi, a.record_id, a.user_id, u.email AS user_email, a.waktu,
            a.data_lama, a.data_baru
       FROM audit_log a LEFT JOIN app_user u ON u.user_id = a.user_id
     ${q.whereSql} ${orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

router.get('/:id', async (req, res) => {
  const { rows } = await query(
    `SELECT a.*, u.email AS user_email FROM audit_log a LEFT JOIN app_user u ON u.user_id = a.user_id WHERE a.log_id = $1`,
    [paramId(req)]);
  if (!rows[0]) throw notFound('Log');
  ok(res, rows[0]);
});

export default router;
