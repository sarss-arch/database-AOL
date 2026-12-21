// Pembuat router CRUD generik untuk data master (M3, F-08..F-10).
// Setiap resource cukup didefinisikan dengan konfigurasi (lihat master.routes.js).
import { Router } from 'express';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { body, buildListQuery, created, definedEntries, ok, paginate, paramId } from '../utils/http.js';

/**
 * @param {object} cfg
 * @param {string} cfg.table         nama tabel
 * @param {string} cfg.pk            kolom primary key
 * @param {string} cfg.label         nama untuk pesan error, mis. 'Client'
 * @param {string} cfg.select        SELECT ... FROM ... (alias tabel utama = t)
 * @param {object} cfg.createSchema  skema zod untuk POST
 * @param {object} cfg.updateSchema  skema zod untuk PUT
 * @param {object} cfg.list          opsi buildListQuery
 * @param {boolean} cfg.softDelete   true = DELETE menonaktifkan (is_active = false)
 * @param {object} cfg.roles         { read, write, remove } daftar peran
 */
export function crudRouter(cfg) {
  const router = Router();
  const roles = {
    read: ['admin', 'produser', 'finance'],
    write: ['admin', 'produser'],
    remove: ['admin'],
    ...cfg.roles,
  };

  const getOne = async (db, id) => (await db.query(`${cfg.select} WHERE t.${cfg.pk} = $1`, [id])).rows[0];

  router.get('/', authorize(...roles.read), async (req, res) => {
    const q = buildListQuery(req.query, cfg.list);
    const sql = cfg.select.replace(/^SELECT/, 'SELECT COUNT(*) OVER() AS _total,');
    const { rows } = await query(`${sql} ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
    const { data, meta } = paginate(rows, q.page, q.limit);
    ok(res, data, meta);
  });

  router.get('/:id', authorize(...roles.read), async (req, res) => {
    const row = await getOne({ query }, paramId(req));
    if (!row) throw notFound(cfg.label);
    ok(res, row);
  });

  router.post('/', authorize(...roles.write), async (req, res) => {
    const d = body(cfg.createSchema, req);
    const entries = definedEntries(d);
    const cols = entries.map(([k]) => k).join(', ');
    const phs = entries.map((_, i) => `$${i + 1}`).join(', ');
    const row = await withTransaction(req.user.user_id, async (c) => {
      const { rows } = await c.query(
        `INSERT INTO ${cfg.table} (${cols}) VALUES (${phs}) RETURNING ${cfg.pk}`,
        entries.map(([, v]) => v),
      );
      return getOne(c, rows[0][cfg.pk]);
    });
    created(res, row);
  });

  router.put('/:id', authorize(...roles.write), async (req, res) => {
    const id = paramId(req);
    const entries = definedEntries(body(cfg.updateSchema, req));
    if (!entries.length) throw badRequest('Tidak ada data yang diubah');
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    const row = await withTransaction(req.user.user_id, async (c) => {
      const { rowCount } = await c.query(
        `UPDATE ${cfg.table} SET ${sets} WHERE ${cfg.pk} = $1`,
        [id, ...entries.map(([, v]) => v)],
      );
      if (!rowCount) throw notFound(cfg.label);
      return getOne(c, id);
    });
    ok(res, row);
  });

  router.delete('/:id', authorize(...roles.remove), async (req, res) => {
    const id = paramId(req);
    const result = await withTransaction(req.user.user_id, async (c) => {
      if (cfg.softDelete) {
        // F-10: data master yang punya is_active dinonaktifkan, tidak dihapus permanen
        const { rows } = await c.query(
          `UPDATE ${cfg.table} SET is_active = false WHERE ${cfg.pk} = $1 RETURNING ${cfg.pk}, is_active`, [id]);
        return rows[0] ? { ...rows[0], deleted: 'soft' } : null;
      }
      // Tabel tanpa is_active: hapus permanen; FK RESTRICT menolak jika masih dipakai (409)
      const { rows } = await c.query(`DELETE FROM ${cfg.table} WHERE ${cfg.pk} = $1 RETURNING ${cfg.pk}`, [id]);
      return rows[0] ? { ...rows[0], deleted: 'hard' } : null;
    });
    if (!result) throw notFound(cfg.label);
    ok(res, result);
  });

  return router;
}
