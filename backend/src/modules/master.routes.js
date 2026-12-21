// M3 – Data master: client, produser, crew, jabatan, lokasi, jenis project,
// kategori alat, peralatan (+ riwayat maintenance, cek ketersediaan).
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, notFound } from '../utils/httpError.js';
import { body, boolQuery, created, dateStr, email, idParam, money, ok, paramId, phone, timeStr, updateSchemaOf } from '../utils/http.js';
import { crudRouter } from './crudFactory.js';

const text = (max) => z.string().trim().min(1, 'Wajib diisi').max(max);
const optText = (max) => z.string().trim().max(max).nullable().optional();
const activeFilter = { is_active: { col: 't.is_active', schema: boolQuery } };

// ---------------------------------------------------------------------------
// Rentang waktu untuk cek ketersediaan: ?tanggal=YYYY-MM-DD[&jam_mulai=HH:MM&jam_selesai=HH:MM]
// ---------------------------------------------------------------------------
const rangeQuery = z.object({
  tanggal: dateStr,
  jam_mulai: timeStr.optional(),
  jam_selesai: timeStr.optional(),
}).refine((v) => (v.jam_mulai ? !!v.jam_selesai : !v.jam_selesai), 'jam_mulai dan jam_selesai harus diisi berpasangan');

function rangeSql(q, startIdx) {
  const r = rangeQuery.parse(q);
  if (r.jam_mulai) {
    return {
      sql: `tsrange($${startIdx}::date + $${startIdx + 1}::time, $${startIdx}::date + $${startIdx + 2}::time)`,
      params: [r.tanggal, r.jam_mulai, r.jam_selesai],
    };
  }
  return { sql: `tsrange($${startIdx}::date, $${startIdx}::date + 1)`, params: [r.tanggal] };
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------
const clientCreate = z.object({
  nama_client: text(100),
  perusahaan: optText(100),
  no_telp: phone,
  email: email.nullable().optional(),
  alamat: optText(1000),
});
const clients = Router();
clients.get('/:id/projects', authorize('admin', 'produser', 'finance'), async (req, res) => {
  const id = paramId(req);
  const c = await query('SELECT client_id, nama_client, perusahaan, no_telp, email, alamat, is_active FROM client WHERE client_id = $1', [id]);
  if (!c.rows[0]) throw notFound('Client');
  const { rows } = await query(
    `SELECT p.project_id, p.kode_project, p.judul_project, p.status, p.tgl_mulai, p.tgl_selesai, p.nilai_project,
            v.total_dibayar, v.sisa_tagihan
       FROM project p JOIN v_ringkasan_project v USING (project_id)
      WHERE p.client_id = $1 ORDER BY p.tgl_mulai DESC`, [id]);
  const aktif = rows.filter((r) => r.status !== 'batal');
  ok(res, {
    client: c.rows[0],
    total_project: aktif.length,
    total_nilai: aktif.reduce((s, r) => s + r.nilai_project, 0),
    projects: rows,
  });
});
clients.use(crudRouter({
  table: 'client', pk: 'client_id', label: 'Client', softDelete: true,
  select: 'SELECT t.* FROM client t',
  createSchema: clientCreate,
  updateSchema: updateSchemaOf(clientCreate, { is_active: z.boolean().optional() }),
  list: {
    searchColumns: ['t.nama_client', 't.perusahaan', 't.email'],
    sortColumns: { nama_client: 't.nama_client', perusahaan: 't.perusahaan', created_at: 't.created_at' },
    defaultSort: 'nama_client', filters: activeFilter,
  },
}));

// ---------------------------------------------------------------------------
// Produser
// ---------------------------------------------------------------------------
const produserCreate = z.object({ nama_produser: text(100), no_telp: phone, email });
const producers = crudRouter({
  table: 'produser', pk: 'produser_id', label: 'Produser', softDelete: true,
  roles: { write: ['admin'] },
  select: `SELECT t.*, (SELECT COUNT(*) FROM project p WHERE p.produser_id = t.produser_id AND p.status NOT IN ('selesai','batal')) AS project_aktif
             FROM produser t`,
  createSchema: produserCreate,
  updateSchema: updateSchemaOf(produserCreate, { is_active: z.boolean().optional() }),
  list: {
    searchColumns: ['t.nama_produser', 't.email'],
    sortColumns: { nama_produser: 't.nama_produser', created_at: 't.created_at' },
    defaultSort: 'nama_produser', filters: activeFilter,
  },
});

// ---------------------------------------------------------------------------
// Jabatan, jenis project, kategori alat (tabel referensi sederhana)
// ---------------------------------------------------------------------------
function lookupRouter(table, pk, nameCol, label) {
  const schema = z.object({ [nameCol]: text(50), deskripsi: optText(1000) });
  return crudRouter({
    table, pk, label,
    select: `SELECT t.* FROM ${table} t`,
    createSchema: schema,
    updateSchema: updateSchemaOf(schema),
    roles: { write: ['admin'] },
    list: { searchColumns: [`t.${nameCol}`], sortColumns: { [nameCol]: `t.${nameCol}`, [pk]: `t.${pk}` }, defaultSort: nameCol },
  });
}
const positions = lookupRouter('jabatan', 'jabatan_id', 'nama_jabatan', 'Jabatan');
const projectTypes = lookupRouter('jenis_project', 'jenis_id', 'nama_jenis', 'Jenis project');
const equipmentCategories = lookupRouter('kategori_alat', 'kategori_id', 'nama_kategori', 'Kategori alat');

// ---------------------------------------------------------------------------
// Lokasi
// ---------------------------------------------------------------------------
const lokasiCreate = z.object({
  nama_lokasi: text(100), alamat: text(1000), kota: text(50),
  biaya_sewa: money.default(0), kontak_pengelola: optText(100),
});
const locations = crudRouter({
  table: 'lokasi', pk: 'lokasi_id', label: 'Lokasi', softDelete: true,
  select: 'SELECT t.* FROM lokasi t',
  createSchema: lokasiCreate,
  updateSchema: updateSchemaOf(lokasiCreate, { is_active: z.boolean().optional() }),
  list: {
    searchColumns: ['t.nama_lokasi', 't.kota', 't.alamat'],
    sortColumns: { nama_lokasi: 't.nama_lokasi', kota: 't.kota', biaya_sewa: 't.biaya_sewa' },
    defaultSort: 'nama_lokasi',
    filters: { ...activeFilter, kota: { col: 't.kota', schema: z.string() } },
  },
});

// ---------------------------------------------------------------------------
// Crew (+ profil riwayat project F-12, cek ketersediaan F-18)
// ---------------------------------------------------------------------------
const crewCreate = z.object({
  nama_crew: text(100), no_telp: phone, email: email.nullable().optional(), jabatan_id: idParam,
});
const crews = Router();
crews.get('/:id/projects', authorize('admin', 'produser', 'finance'), async (req, res) => {
  const id = paramId(req);
  const c = await query(
    `SELECT c.crew_id, c.nama_crew, c.no_telp, c.email, c.is_active, j.nama_jabatan
       FROM crew c JOIN jabatan j USING (jabatan_id) WHERE c.crew_id = $1`, [id]);
  if (!c.rows[0]) throw notFound('Crew');
  const { rows } = await query(
    `SELECT project_id, kode_project, judul_project, status_project, peran, honor, status_bayar_honor, tgl_bayar_honor
       FROM v_honor_crew WHERE crew_id = $1 ORDER BY kode_project DESC`, [id]);
  ok(res, {
    crew: c.rows[0],
    total_project: rows.length,
    total_honor: rows.reduce((s, r) => s + r.honor, 0),
    honor_belum_dibayar: rows.filter((r) => !r.status_bayar_honor).reduce((s, r) => s + r.honor, 0),
    projects: rows,
  });
});
crews.get('/:id/availability', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const r = rangeSql(req.query, 2);
  const { rows } = await query(
    `SELECT c.crew_id, c.nama_crew, fn_crew_tersedia(c.crew_id, ${r.sql}) AS tersedia
       FROM crew c WHERE c.crew_id = $1`, [id, ...r.params]);
  if (!rows[0]) throw notFound('Crew');
  const bentrok = await query(
    `SELECT j.jadwal_id, j.tanggal, j.jam_mulai, j.jam_selesai, p.kode_project, p.judul_project, l.nama_lokasi
       FROM jadwal_crew jc
       JOIN jadwal_syuting j USING (jadwal_id)
       JOIN project p ON p.project_id = j.project_id
       JOIN lokasi l ON l.lokasi_id = j.lokasi_id
      WHERE jc.crew_id = $1 AND j.status <> 'batal' AND j.waktu && ${r.sql}
      ORDER BY j.waktu`, [id, ...r.params]);
  ok(res, { ...rows[0], jadwal_bentrok: bentrok.rows });
});
crews.use(crudRouter({
  table: 'crew', pk: 'crew_id', label: 'Crew', softDelete: true,
  select: 'SELECT t.*, j.nama_jabatan FROM crew t JOIN jabatan j ON j.jabatan_id = t.jabatan_id',
  createSchema: crewCreate,
  updateSchema: updateSchemaOf(crewCreate, { is_active: z.boolean().optional() }),
  list: {
    searchColumns: ['t.nama_crew', 't.email', 'j.nama_jabatan'],
    sortColumns: { nama_crew: 't.nama_crew', nama_jabatan: 'j.nama_jabatan', created_at: 't.created_at' },
    defaultSort: 'nama_crew',
    filters: { ...activeFilter, jabatan_id: { col: 't.jabatan_id', schema: idParam } },
  },
}));

// ---------------------------------------------------------------------------
// Peralatan (+ inventaris per tanggal F-26, ketersediaan, maintenance F-27)
// ---------------------------------------------------------------------------
const kondisi = z.enum(['baik', 'maintenance', 'rusak']);
const alatCreate = z.object({
  kode_alat: text(20), nama_alat: text(100), merk: optText(50),
  kategori_id: idParam, stok: z.coerce.number().int().min(0), kondisi: kondisi.optional(),
});
const equipment = Router();

// Stok total, terpakai, tersedia untuk semua alat pada tanggal/jam tertentu
equipment.get('/inventory', authorize('admin', 'produser', 'finance'), async (req, res) => {
  const r = rangeSql(req.query, 1);
  const params = [...r.params];
  let filter = '';
  if (req.query.kategori_id) {
    params.push(idParam.parse(req.query.kategori_id));
    filter = `WHERE a.kategori_id = $${params.length}`;
  }
  const { rows } = await query(
    `SELECT a.alat_id, a.kode_alat, a.nama_alat, a.merk, k.nama_kategori, a.kondisi, a.stok,
            a.stok - fn_stok_tersedia(a.alat_id, ${r.sql}) AS stok_terpakai,
            CASE WHEN a.kondisi = 'baik' THEN fn_stok_tersedia(a.alat_id, ${r.sql}) ELSE 0 END AS stok_tersedia
       FROM peralatan a JOIN kategori_alat k USING (kategori_id)
       ${filter}
      ORDER BY k.nama_kategori, a.nama_alat`, params);
  ok(res, rows);
});

equipment.get('/:id/availability', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const r = rangeSql(req.query, 2);
  const { rows } = await query(
    `SELECT a.alat_id, a.nama_alat, a.kondisi, a.stok, fn_stok_tersedia(a.alat_id, ${r.sql}) AS stok_tersedia
       FROM peralatan a WHERE a.alat_id = $1`, [id, ...r.params]);
  if (!rows[0]) throw notFound('Peralatan');
  const alokasi = await query(
    `SELECT j.jadwal_id, j.tanggal, j.jam_mulai, j.jam_selesai, p.kode_project, jp.jumlah_unit
       FROM jadwal_peralatan jp
       JOIN jadwal_syuting j USING (jadwal_id)
       JOIN project p ON p.project_id = j.project_id
      WHERE jp.alat_id = $1 AND j.status <> 'batal' AND j.waktu && ${r.sql}
      ORDER BY j.waktu`, [id, ...r.params]);
  const a = rows[0];
  ok(res, { ...a, bisa_dialokasikan: a.kondisi === 'baik' && a.stok_tersedia > 0, alokasi: alokasi.rows });
});

const maintCreate = z.object({
  tgl_mulai: dateStr, tgl_selesai: dateStr.nullable().optional(), deskripsi: text(2000), biaya: money.default(0),
});
equipment.get('/:id/maintenance', authorize('admin', 'produser', 'finance'), async (req, res) => {
  const id = paramId(req);
  const { rows } = await query('SELECT * FROM maintenance_alat WHERE alat_id = $1 ORDER BY tgl_mulai DESC', [id]);
  ok(res, rows);
});
// Mencatat maintenance. Jika belum selesai (tgl_selesai kosong), kondisi alat otomatis jadi 'maintenance'.
equipment.post('/:id/maintenance', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const d = body(maintCreate, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const a = await c.query('SELECT alat_id FROM peralatan WHERE alat_id = $1 FOR UPDATE', [id]);
    if (!a.rows[0]) throw notFound('Peralatan');
    const { rows } = await c.query(
      `INSERT INTO maintenance_alat (alat_id, tgl_mulai, tgl_selesai, deskripsi, biaya)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, d.tgl_mulai, d.tgl_selesai ?? null, d.deskripsi, d.biaya]);
    if (!d.tgl_selesai) await c.query(`UPDATE peralatan SET kondisi = 'maintenance' WHERE alat_id = $1`, [id]);
    return rows[0];
  });
  created(res, row);
});
// Menyelesaikan / mengubah maintenance. Jika tidak ada maintenance yang masih berjalan, kondisi kembali 'baik'.
equipment.put('/:id/maintenance/:maintenanceId', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const mid = paramId(req, 'maintenanceId');
  const d = body(updateSchemaOf(maintCreate), req);
  const entries = Object.entries(d).filter(([, v]) => v !== undefined);
  if (!entries.length) throw badRequest('Tidak ada data yang diubah');
  const row = await withTransaction(req.user.user_id, async (c) => {
    const sets = entries.map(([k], i) => `${k} = $${i + 3}`).join(', ');
    const { rows } = await c.query(
      `UPDATE maintenance_alat SET ${sets} WHERE maintenance_id = $1 AND alat_id = $2 RETURNING *`,
      [mid, id, ...entries.map(([, v]) => v)]);
    if (!rows[0]) throw notFound('Data maintenance');
    const open = await c.query('SELECT 1 FROM maintenance_alat WHERE alat_id = $1 AND tgl_selesai IS NULL', [id]);
    await c.query(
      `UPDATE peralatan SET kondisi = $2 WHERE alat_id = $1 AND kondisi <> 'rusak'`,
      [id, open.rowCount ? 'maintenance' : 'baik']);
    return rows[0];
  });
  ok(res, row);
});

equipment.use(crudRouter({
  table: 'peralatan', pk: 'alat_id', label: 'Peralatan',
  select: 'SELECT t.*, k.nama_kategori FROM peralatan t JOIN kategori_alat k ON k.kategori_id = t.kategori_id',
  createSchema: alatCreate,
  updateSchema: updateSchemaOf(alatCreate),
  list: {
    searchColumns: ['t.kode_alat', 't.nama_alat', 't.merk', 'k.nama_kategori'],
    sortColumns: { nama_alat: 't.nama_alat', kode_alat: 't.kode_alat', stok: 't.stok', nama_kategori: 'k.nama_kategori' },
    defaultSort: 'nama_alat',
    filters: { kategori_id: { col: 't.kategori_id', schema: idParam }, kondisi: { col: 't.kondisi', schema: kondisi } },
  },
}));

export const masterRouters = {
  '/clients': clients,
  '/producers': producers,
  '/crews': crews,
  '/positions': positions,
  '/locations': locations,
  '/project-types': projectTypes,
  '/equipment-categories': equipmentCategories,
  '/equipment': equipment,
};
