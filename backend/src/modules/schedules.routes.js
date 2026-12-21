// M6 – Jadwal syuting & lokasi, alokasi peralatan (M7) dan penugasan crew per jadwal (F-19)
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, conflict, notFound } from '../utils/httpError.js';
import { body, buildListQuery, created, dateStr, definedEntries, idParam, ok, paginate, paramId, timeStr, updateSchemaOf } from '../utils/http.js';
import { loadProjectForWrite, loadScheduleForWrite } from './access.js';

const router = Router();
const ALL = ['admin', 'produser', 'finance'];
const WRITE = ['admin', 'produser'];
const STATUS_JADWAL = ['terjadwal', 'selesai', 'ditunda', 'batal'];

const SELECT = `
  SELECT j.jadwal_id, j.project_id, p.kode_project, p.judul_project, p.produser_id,
         j.lokasi_id, l.nama_lokasi, l.kota, j.tanggal, j.jam_mulai, j.jam_selesai, j.status, j.keterangan,
         (SELECT COUNT(*) FROM jadwal_crew jc WHERE jc.jadwal_id = j.jadwal_id) AS jumlah_crew,
         (SELECT COALESCE(SUM(jumlah_unit), 0) FROM jadwal_peralatan jp WHERE jp.jadwal_id = j.jadwal_id) AS jumlah_unit_alat
    FROM jadwal_syuting j
    JOIN project p ON p.project_id = j.project_id
    JOIN lokasi l  ON l.lokasi_id  = j.lokasi_id`;

const jadwalCreate = z.object({
  project_id: idParam,
  lokasi_id: idParam,
  tanggal: dateStr,
  jam_mulai: timeStr,
  jam_selesai: timeStr,
  keterangan: z.string().max(2000).nullable().optional(),
});
const jadwalUpdate = updateSchemaOf(jadwalCreate).omit({ project_id: true });

function checkInsideProject(tanggal, project) {
  if (tanggal < project.tgl_mulai || (project.tgl_selesai && tanggal > project.tgl_selesai)) {
    throw badRequest(`Tanggal jadwal harus di antara ${project.tgl_mulai} dan ${project.tgl_selesai ?? 'tanpa batas'} (rentang project)`);
  }
}

/**
 * Setelah tanggal/jam/status jadwal berubah, cek ulang crew dan alat yang sudah dialokasikan.
 * (Trigger database hanya mengecek saat alokasi dibuat; lihat "Batasan" di database/README.md.)
 */
async function recheckAllocations(c, jadwalId) {
  const crew = await c.query(
    `SELECT cr.nama_crew, o.jadwal_id AS bentrok_dengan
       FROM jadwal_syuting j
       JOIN jadwal_crew jc ON jc.jadwal_id = j.jadwal_id
       JOIN crew cr ON cr.crew_id = jc.crew_id
       JOIN jadwal_crew oc ON oc.crew_id = jc.crew_id AND oc.jadwal_id <> j.jadwal_id
       JOIN jadwal_syuting o ON o.jadwal_id = oc.jadwal_id
      WHERE j.jadwal_id = $1 AND j.status <> 'batal' AND o.status <> 'batal' AND o.waktu && j.waktu
      LIMIT 1`, [jadwalId]);
  if (crew.rows[0]) {
    throw conflict(`[AB-08] Crew ${crew.rows[0].nama_crew} bentrok dengan jadwal #${crew.rows[0].bentrok_dengan} pada waktu baru`, { rule: 'AB-08' });
  }
  const alat = await c.query(
    `SELECT a.nama_alat, a.stok, SUM(ojp.jumlah_unit) AS terpakai
       FROM jadwal_syuting j
       JOIN jadwal_peralatan jp ON jp.jadwal_id = j.jadwal_id
       JOIN peralatan a ON a.alat_id = jp.alat_id
       JOIN jadwal_peralatan ojp ON ojp.alat_id = jp.alat_id
       JOIN jadwal_syuting o ON o.jadwal_id = ojp.jadwal_id AND o.status <> 'batal' AND o.waktu && j.waktu
      WHERE j.jadwal_id = $1 AND j.status <> 'batal'
      GROUP BY a.alat_id, a.nama_alat, a.stok
     HAVING SUM(ojp.jumlah_unit) > a.stok
      LIMIT 1`, [jadwalId]);
  if (alat.rows[0]) {
    const a = alat.rows[0];
    throw conflict(`[AB-09] Stok ${a.nama_alat} tidak cukup pada waktu baru: stok ${a.stok}, dibutuhkan ${a.terpakai}`, { rule: 'AB-09' });
  }
}

async function getJadwal(db, id) {
  const j = (await db.query(`${SELECT} WHERE j.jadwal_id = $1`, [id])).rows[0];
  if (!j) return null;
  const [crew, alat] = await Promise.all([
    db.query(`SELECT jc.crew_id, c.nama_crew, jb.nama_jabatan, pc.peran, jc.call_time
                FROM jadwal_crew jc JOIN crew c USING (crew_id) JOIN jabatan jb USING (jabatan_id)
                LEFT JOIN project_crew pc ON pc.crew_id = jc.crew_id AND pc.project_id = $2
               WHERE jc.jadwal_id = $1 ORDER BY c.nama_crew`, [id, j.project_id]),
    db.query(`SELECT jp.alat_id, a.kode_alat, a.nama_alat, k.nama_kategori, jp.jumlah_unit
                FROM jadwal_peralatan jp JOIN peralatan a USING (alat_id) JOIN kategori_alat k USING (kategori_id)
               WHERE jp.jadwal_id = $1 ORDER BY a.nama_alat`, [id]),
  ]);
  return { ...j, crew: crew.rows, peralatan: alat.rows };
}

// ---------------------------------------------------------------------------
// Jadwal
// ---------------------------------------------------------------------------
// Daftar jadwal; untuk kalender kirim ?from=YYYY-MM-DD&to=YYYY-MM-DD&limit=100 (F-22)
router.get('/', authorize(...ALL), async (req, res) => {
  const q = buildListQuery(req.query, {
    searchColumns: ['p.judul_project', 'p.kode_project', 'l.nama_lokasi', 'j.keterangan'],
    sortColumns: { tanggal: 'j.tanggal, j.jam_mulai', kode_project: 'p.kode_project', nama_lokasi: 'l.nama_lokasi' },
    defaultSort: 'tanggal',
    filters: {
      project_id: { col: 'j.project_id', schema: idParam },
      lokasi_id: { col: 'j.lokasi_id', schema: idParam },
      produser_id: { col: 'p.produser_id', schema: idParam },
      status: { col: 'j.status', schema: z.enum(STATUS_JADWAL) },
      from: { col: 'j.tanggal', op: '>=', schema: dateStr },
      to: { col: 'j.tanggal', op: '<=', schema: dateStr },
    },
  });
  const sql = SELECT.replace('SELECT', 'SELECT COUNT(*) OVER() AS _total,');
  const { rows } = await query(`${sql} ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

router.get('/:id', authorize(...ALL), async (req, res) => {
  const j = await getJadwal({ query }, paramId(req));
  if (!j) throw notFound('Jadwal');
  ok(res, j);
});

router.post('/', authorize(...WRITE), async (req, res) => {
  const d = body(jadwalCreate, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const project = await loadProjectForWrite(c, req.user, d.project_id);
    if (['selesai', 'batal'].includes(project.status)) throw badRequest(`Project berstatus ${project.status}, jadwal tidak bisa ditambah`);
    checkInsideProject(d.tanggal, project);
    const lok = await c.query('SELECT is_active FROM lokasi WHERE lokasi_id = $1', [d.lokasi_id]);
    if (!lok.rows[0]) throw notFound('Lokasi');
    if (!lok.rows[0].is_active) throw badRequest('Lokasi sudah nonaktif');
    // ex_jadwal_lokasi (EXCLUDE) menolak lokasi bentrok -> 409
    const { rows } = await c.query(
      `INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai, keterangan)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING jadwal_id`,
      [d.project_id, d.lokasi_id, d.tanggal, d.jam_mulai, d.jam_selesai, d.keterangan ?? null]);
    return getJadwal(c, rows[0].jadwal_id);
  });
  created(res, row);
});

router.put('/:id', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const d = body(jadwalUpdate, req);
  const entries = definedEntries(d);
  if (!entries.length) throw badRequest('Tidak ada data yang diubah');
  const row = await withTransaction(req.user.user_id, async (c) => {
    const jadwal = await loadScheduleForWrite(c, req.user, id);
    if (d.tanggal) checkInsideProject(d.tanggal, jadwal);
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    await c.query(`UPDATE jadwal_syuting SET ${sets} WHERE jadwal_id = $1`, [id, ...entries.map(([, v]) => v)]);
    if (d.tanggal || d.jam_mulai || d.jam_selesai) await recheckAllocations(c, id);
    return getJadwal(c, id);
  });
  ok(res, row);
});

// Ubah status jadwal (F-23). Mengaktifkan lagi jadwal batal ikut dicek ulang bentroknya.
router.patch('/:id/status', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const { status } = body(z.object({ status: z.enum(STATUS_JADWAL) }), req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const jadwal = await loadScheduleForWrite(c, req.user, id);
    await c.query('UPDATE jadwal_syuting SET status = $2 WHERE jadwal_id = $1', [id, status]);
    if (jadwal.status === 'batal' && status !== 'batal') await recheckAllocations(c, id);
    return getJadwal(c, id);
  });
  ok(res, row);
});

router.delete('/:id', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadScheduleForWrite(c, req.user, id);
    // jadwal_crew dan jadwal_peralatan ikut terhapus (ON DELETE CASCADE)
    return (await c.query('DELETE FROM jadwal_syuting WHERE jadwal_id = $1 RETURNING jadwal_id', [id])).rows[0];
  });
  ok(res, row);
});

// ---------------------------------------------------------------------------
// Peralatan per jadwal (F-24, F-25)
// ---------------------------------------------------------------------------
const alatSchema = z.object({ alat_id: idParam, jumlah_unit: z.coerce.number().int().positive('Jumlah unit harus lebih dari 0') });

router.get('/:id/equipment', authorize(...ALL), async (req, res) => {
  const j = await getJadwal({ query }, paramId(req));
  if (!j) throw notFound('Jadwal');
  ok(res, j.peralatan);
});

// Tambah alat ke jadwal. Jika alat sudah ada di jadwal, jumlah unitnya diganti.
// trg_cek_stok_alat menolak stok kurang (409) dan alat yang tidak berkondisi baik.
router.post('/:id/equipment', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const d = body(alatSchema, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const jadwal = await loadScheduleForWrite(c, req.user, id);
    if (jadwal.status === 'batal') throw badRequest('Jadwal sudah batal');
    const { rows } = await c.query(
      `INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES ($1, $2, $3)
       ON CONFLICT (jadwal_id, alat_id) DO UPDATE SET jumlah_unit = EXCLUDED.jumlah_unit
       RETURNING *`, [id, d.alat_id, d.jumlah_unit]);
    return rows[0];
  });
  created(res, row);
});

router.delete('/:id/equipment/:alatId', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const alatId = paramId(req, 'alatId');
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadScheduleForWrite(c, req.user, id);
    return (await c.query('DELETE FROM jadwal_peralatan WHERE jadwal_id = $1 AND alat_id = $2 RETURNING *', [id, alatId])).rows[0];
  });
  if (!row) throw notFound('Alat di jadwal ini');
  ok(res, row);
});

// ---------------------------------------------------------------------------
// Crew per jadwal (F-19)
// ---------------------------------------------------------------------------
const crewSchema = z.object({ crew_id: idParam, call_time: timeStr.nullable().optional() });

router.get('/:id/crews', authorize(...ALL), async (req, res) => {
  const j = await getJadwal({ query }, paramId(req));
  if (!j) throw notFound('Jadwal');
  ok(res, j.crew);
});

// Crew harus sudah terdaftar di project (project_crew). trg_cek_bentrok_crew menolak bentrok (409).
router.post('/:id/crews', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const d = body(crewSchema, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const jadwal = await loadScheduleForWrite(c, req.user, id);
    if (jadwal.status === 'batal') throw badRequest('Jadwal sudah batal');
    const inProject = await c.query('SELECT 1 FROM project_crew WHERE project_id = $1 AND crew_id = $2', [jadwal.project_id, d.crew_id]);
    if (!inProject.rowCount) throw badRequest('Crew belum ditambahkan ke project ini. Tambahkan dulu lewat /projects/:id/crews');
    const { rows } = await c.query(
      `INSERT INTO jadwal_crew (jadwal_id, crew_id, call_time) VALUES ($1, $2, $3)
       ON CONFLICT (jadwal_id, crew_id) DO UPDATE SET call_time = EXCLUDED.call_time
       RETURNING *`, [id, d.crew_id, d.call_time ?? null]);
    return rows[0];
  });
  created(res, row);
});

router.delete('/:id/crews/:crewId', authorize(...WRITE), async (req, res) => {
  const id = paramId(req);
  const crewId = paramId(req, 'crewId');
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadScheduleForWrite(c, req.user, id);
    return (await c.query('DELETE FROM jadwal_crew WHERE jadwal_id = $1 AND crew_id = $2 RETURNING *', [id, crewId])).rows[0];
  });
  if (!row) throw notFound('Crew di jadwal ini');
  ok(res, row);
});

export default router;
