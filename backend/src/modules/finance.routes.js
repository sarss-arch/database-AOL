// M8 – Tagihan & pembayaran client, M9 – rekap honor crew
import { Router } from 'express';
import { z } from 'zod';
import { query, refreshStatusTagihan, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { body, boolQuery, buildListQuery, created, dateStr, definedEntries, idParam, ok, paginate, paramId } from '../utils/http.js';

const ALL = ['admin', 'produser', 'finance'];
const FIN = ['admin', 'finance'];
const TAHAP = ['dp', 'termin', 'pelunasan'];
const STATUS_TAGIHAN = ['belum_bayar', 'sebagian', 'lunas', 'terlambat'];
const METODE = ['transfer', 'tunai', 'qris', 'kartu'];

// v_status_tagihan menghitung status "efektif" hari ini (terlambat dihitung saat dibaca)
const INVOICE_SELECT = `
  SELECT v.*, t.project_id, t.status AS status_tersimpan
    FROM v_status_tagihan v JOIN tagihan t USING (tagihan_id)`;

async function getInvoice(db, id) {
  const inv = (await db.query(`${INVOICE_SELECT} WHERE v.tagihan_id = $1`, [id])).rows[0];
  if (!inv) return null;
  const pays = await db.query('SELECT * FROM pembayaran WHERE tagihan_id = $1 ORDER BY tgl_bayar, pembayaran_id', [id]);
  return { ...inv, pembayaran: pays.rows };
}

// ===========================================================================
// /invoices
// ===========================================================================
export const invoices = Router();

const invoiceCreate = z.object({
  project_id: idParam,
  tahap: z.enum(TAHAP),
  jumlah_tagihan: z.coerce.number().positive('Jumlah tagihan harus lebih dari 0'),
  tgl_terbit: dateStr.optional(),
  jatuh_tempo: dateStr.nullable().optional(),
});
const invoiceUpdate = z.object({
  tahap: z.enum(TAHAP).optional(),
  jumlah_tagihan: z.coerce.number().positive().optional(),
  tgl_terbit: dateStr.optional(),
  jatuh_tempo: dateStr.nullable().optional(),
});

invoices.get('/', authorize(...ALL), async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['v.no_invoice', 'v.kode_project', 'v.judul_project', 'v.nama_client'],
    sortColumns: { jatuh_tempo: 'v.jatuh_tempo', tgl_terbit: 'v.tgl_terbit', no_invoice: 'v.no_invoice', sisa: 'v.sisa', hari_terlambat: 'v.hari_terlambat' },
    defaultSort: 'tgl_terbit',
    filters: {
      project_id: { col: 't.project_id', schema: idParam },
      status: { col: 'v.status_efektif', schema: z.enum(STATUS_TAGIHAN) },
      tahap: { col: 'v.tahap', schema: z.enum(TAHAP) },
      from: { col: 'v.tgl_terbit', op: '>=', schema: dateStr },
      to: { col: 'v.tgl_terbit', op: '<=', schema: dateStr },
    },
    // ?belum_lunas=true -> hanya tagihan yang masih punya sisa
    where: req.query.belum_lunas === 'true' ? [{ sql: "v.status_efektif <> $?", value: 'lunas' }] : [],
  });
  const sql = INVOICE_SELECT.replace('SELECT', 'SELECT COUNT(*) OVER() AS _total,');
  const { rows } = await query(`${sql} ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

// Hitung ulang status semua tagihan belum lunas (jalankan harian / tombol di frontend)
invoices.post('/refresh-status', authorize(...FIN), async (req, res) => {
  const updated = await withTransaction(req.user.user_id, (c) => refreshStatusTagihan(c));
  ok(res, { diperbarui: updated });
});

invoices.get('/:id', authorize(...ALL), async (req, res) => {
  const inv = await getInvoice({ query }, paramId(req));
  if (!inv) throw notFound('Tagihan');
  ok(res, inv);
});

// Data lengkap untuk halaman invoice siap cetak (F-32)
invoices.get('/:id/print', authorize(...ALL), async (req, res) => {
  const inv = await getInvoice({ query }, paramId(req));
  if (!inv) throw notFound('Tagihan');
  const p = await query(
    `SELECT p.kode_project, p.judul_project, p.nilai_project, c.nama_client, c.perusahaan, c.alamat, c.email, c.no_telp,
            pr.nama_produser
       FROM project p JOIN client c USING (client_id) JOIN produser pr USING (produser_id)
      WHERE p.project_id = $1`, [inv.project_id]);
  ok(res, { invoice: inv, project: p.rows[0] });
});

// no_invoice dibuat otomatis oleh trigger. trg_cek_total_tagihan menolak total > nilai project (409).
invoices.post('/', authorize(...FIN), async (req, res) => {
  const d = body(invoiceCreate, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const p = await c.query('SELECT status FROM project WHERE project_id = $1', [d.project_id]);
    if (!p.rows[0]) throw notFound('Project');
    if (p.rows[0].status === 'batal') throw badRequest('Project sudah batal, tidak bisa membuat tagihan');
    const cols = ['project_id', 'tahap', 'jumlah_tagihan', 'jatuh_tempo'];
    const vals = [d.project_id, d.tahap, d.jumlah_tagihan, d.jatuh_tempo ?? null];
    if (d.tgl_terbit) { cols.push('tgl_terbit'); vals.push(d.tgl_terbit); }
    const { rows } = await c.query(
      `INSERT INTO tagihan (${cols.join(', ')}) VALUES (${vals.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING tagihan_id`, vals);
    return getInvoice(c, rows[0].tagihan_id);
  });
  created(res, row);
});

invoices.put('/:id', authorize(...FIN), async (req, res) => {
  const id = paramId(req);
  const entries = definedEntries(body(invoiceUpdate, req));
  if (!entries.length) throw badRequest('Tidak ada data yang diubah');
  const row = await withTransaction(req.user.user_id, async (c) => {
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    const { rowCount } = await c.query(`UPDATE tagihan SET ${sets} WHERE tagihan_id = $1`, [id, ...entries.map(([, v]) => v)]);
    if (!rowCount) throw notFound('Tagihan');
    const inv = await getInvoice(c, id);
    if (inv.total_dibayar > inv.jumlah_tagihan) {
      throw badRequest(`Jumlah tagihan tidak boleh di bawah total yang sudah dibayar (${inv.total_dibayar})`);
    }
    return inv;
  });
  ok(res, row);
});

// Tagihan yang sudah punya pembayaran tidak bisa dihapus (FK RESTRICT -> 409)
invoices.delete('/:id', authorize(...FIN), async (req, res) => {
  const id = paramId(req);
  const { rows } = await withTransaction(req.user.user_id, (c) =>
    c.query('DELETE FROM tagihan WHERE tagihan_id = $1 RETURNING tagihan_id, no_invoice', [id]));
  if (!rows[0]) throw notFound('Tagihan');
  ok(res, rows[0]);
});

invoices.get('/:id/payments', authorize(...ALL), async (req, res) => {
  const inv = await getInvoice({ query }, paramId(req));
  if (!inv) throw notFound('Tagihan');
  ok(res, inv.pembayaran);
});

// Catat pembayaran lewat stored procedure: satu transaksi, status tagihan diperbarui database (F-29, F-30)
const paymentSchema = z.object({
  tgl_bayar: dateStr,
  jumlah: z.coerce.number().positive('Jumlah pembayaran harus lebih dari 0'),
  metode: z.enum(METODE),
  bukti_ref: z.string().trim().max(100).nullable().optional(),
});
invoices.post('/:id/payments', authorize(...FIN), async (req, res) => {
  const id = paramId(req);
  const d = body(paymentSchema, req);
  const inv = await withTransaction(req.user.user_id, async (c) => {
    const exists = await c.query('SELECT 1 FROM tagihan WHERE tagihan_id = $1', [id]);
    if (!exists.rowCount) throw notFound('Tagihan');
    await c.query('CALL sp_catat_pembayaran($1, $2, $3, $4, $5)', [id, d.tgl_bayar, d.jumlah, d.metode, d.bukti_ref ?? null]);
    return getInvoice(c, id);
  });
  created(res, inv);
});

// ===========================================================================
// /payments
// ===========================================================================
export const payments = Router();

payments.get('/', authorize(...ALL), async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['t.no_invoice', 'p.kode_project', 'c.nama_client', 'b.bukti_ref'],
    sortColumns: { tgl_bayar: 'b.tgl_bayar', jumlah: 'b.jumlah', no_invoice: 't.no_invoice' },
    defaultSort: 'tgl_bayar',
    filters: {
      metode: { col: 'b.metode', schema: z.enum(METODE) },
      project_id: { col: 't.project_id', schema: idParam },
      from: { col: 'b.tgl_bayar', op: '>=', schema: dateStr },
      to: { col: 'b.tgl_bayar', op: '<=', schema: dateStr },
    },
  });
  const { rows } = await query(
    `SELECT COUNT(*) OVER() AS _total, b.*, t.no_invoice, t.tahap, t.project_id, p.kode_project, p.judul_project, c.nama_client
       FROM pembayaran b
       JOIN tagihan t ON t.tagihan_id = b.tagihan_id
       JOIN project p ON p.project_id = t.project_id
       JOIN client c  ON c.client_id  = p.client_id
     ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

// Koreksi: hapus pembayaran yang salah input (status tagihan dihitung ulang oleh trigger)
payments.delete('/:id', authorize(...FIN), async (req, res) => {
  const id = paramId(req);
  const { rows } = await withTransaction(req.user.user_id, (c) =>
    c.query('DELETE FROM pembayaran WHERE pembayaran_id = $1 RETURNING pembayaran_id, tagihan_id', [id]));
  if (!rows[0]) throw notFound('Pembayaran');
  ok(res, rows[0]);
});

// ===========================================================================
// /honors – rekap honor crew (M9)
// ===========================================================================
export const honors = Router();

honors.get('/', authorize(...FIN), async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['nama_crew', 'kode_project', 'judul_project'],
    sortColumns: { nama_crew: 'nama_crew', honor: 'honor', bulan: 'bulan', kode_project: 'kode_project' },
    defaultSort: 'bulan',
    filters: {
      crew_id: { col: 'crew_id', schema: idParam },
      project_id: { col: 'project_id', schema: idParam },
      status_bayar_honor: { col: 'status_bayar_honor', schema: boolQuery },
      bulan: { col: 'bulan', schema: dateStr },
    },
  });
  const { rows } = await query(`SELECT COUNT(*) OVER() AS _total, * FROM v_honor_crew ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

// Rekap per crew per bulan (F-34): ?from=2026-01-01&to=2026-12-31
honors.get('/summary', authorize(...FIN), async (req, res) => {
  const r = z.object({ from: dateStr.optional(), to: dateStr.optional() }).parse(req.query);
  const { rows } = await query(
    `SELECT crew_id, nama_crew, nama_jabatan, bulan,
            COUNT(*)                                             AS jumlah_project,
            SUM(honor)                                           AS total_honor,
            COALESCE(SUM(honor) FILTER (WHERE status_bayar_honor), 0)     AS sudah_dibayar,
            COALESCE(SUM(honor) FILTER (WHERE NOT status_bayar_honor), 0) AS belum_dibayar
       FROM v_honor_crew
      WHERE status_project <> 'batal'
        AND ($1::date IS NULL OR bulan >= date_trunc('month', $1::date))
        AND ($2::date IS NULL OR bulan <= $2::date)
      GROUP BY crew_id, nama_crew, nama_jabatan, bulan
      ORDER BY bulan DESC, nama_crew`, [r.from ?? null, r.to ?? null]);
  ok(res, rows);
});
