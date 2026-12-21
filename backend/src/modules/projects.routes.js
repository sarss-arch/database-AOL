// M4 – Manajemen project, M5 – crew project, M9 – honor crew
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { badRequest, forbidden, notFound } from '../utils/httpError.js';
import { body, buildListQuery, created, dateStr, definedEntries, idParam, money, ok, paginate, paramId, updateSchemaOf } from '../utils/http.js';
import { loadProjectForWrite } from './access.js';

const router = Router();
const ALL = ['admin', 'produser', 'finance'];

export const STATUS_PROJECT = ['draft', 'konfirmasi', 'pra_produksi', 'produksi', 'pasca_produksi', 'selesai', 'batal'];
// Alur status (PRD 7.2), sama dengan trg_fn_cek_status_project; dipakai frontend untuk tombol
export const NEXT_STATUS = {
  draft: ['konfirmasi', 'batal'],
  konfirmasi: ['pra_produksi', 'batal'],
  pra_produksi: ['produksi', 'batal'],
  produksi: ['pasca_produksi'],
  pasca_produksi: ['selesai'],
  selesai: [],
  batal: [],
};

const LIST_SELECT = `
  SELECT COUNT(*) OVER() AS _total,
         p.project_id, p.kode_project, p.judul_project, p.status,
         p.client_id, c.nama_client, p.produser_id, pr.nama_produser, p.jenis_id, jp.nama_jenis,
         p.tgl_mulai, p.tgl_selesai, p.nilai_project, p.created_at, p.updated_at
    FROM project p
    JOIN client c         ON c.client_id = p.client_id
    JOIN produser pr      ON pr.produser_id = p.produser_id
    JOIN jenis_project jp ON jp.jenis_id = p.jenis_id`;

const projectCreate = z.object({
  judul_project: z.string().trim().min(1, 'Wajib diisi').max(150),
  client_id: idParam,
  produser_id: idParam.optional(), // produser: otomatis diisi dari akunnya
  jenis_id: idParam,
  tgl_mulai: dateStr,
  tgl_selesai: dateStr.nullable().optional(),
  nilai_project: z.coerce.number().positive('Nilai project harus lebih dari 0'),
  catatan: z.string().max(2000).nullable().optional(),
});
const projectUpdate = updateSchemaOf(projectCreate);

// ---------------------------------------------------------------------------
// Daftar, detail, buat, ubah, hapus
// ---------------------------------------------------------------------------
router.get('/', authorize(...ALL), async (req, res) => {
  const where = [];
  // ?mine=true untuk produser: hanya project miliknya
  if (req.query.mine === 'true' && req.user.peran === 'produser') {
    where.push({ sql: 'p.produser_id = $?', value: req.user.produser_id });
  }
  const q = buildListQuery(req.query, {
    searchColumns: ['p.judul_project', 'p.kode_project', 'c.nama_client'],
    sortColumns: {
      kode_project: 'p.kode_project', judul_project: 'p.judul_project', tgl_mulai: 'p.tgl_mulai',
      nilai_project: 'p.nilai_project', status: 'p.status', nama_client: 'c.nama_client',
    },
    defaultSort: 'tgl_mulai',
    filters: {
      status: { col: 'p.status', schema: z.enum(STATUS_PROJECT) },
      client_id: { col: 'p.client_id', schema: idParam },
      produser_id: { col: 'p.produser_id', schema: idParam },
      jenis_id: { col: 'p.jenis_id', schema: idParam },
      from: { col: 'p.tgl_mulai', op: '>=', schema: dateStr },
      to: { col: 'p.tgl_mulai', op: '<=', schema: dateStr },
    },
    where,
  });
  const { rows } = await query(`${LIST_SELECT} ${q.whereSql} ${q.orderSql} ${q.limitSql}`, q.params);
  const { data, meta } = paginate(rows, q.page, q.limit);
  ok(res, data, meta);
});

// Detail lengkap untuk halaman detail project (F-15): info, crew, jadwal + alat, tagihan, ringkasan
router.get('/:id', authorize(...ALL), async (req, res) => {
  const id = paramId(req);
  const p = await query(
    `SELECT p.*, c.nama_client, c.perusahaan, c.no_telp AS telp_client, c.email AS email_client,
            pr.nama_produser, jp.nama_jenis
       FROM project p
       JOIN client c ON c.client_id = p.client_id
       JOIN produser pr ON pr.produser_id = p.produser_id
       JOIN jenis_project jp ON jp.jenis_id = p.jenis_id
      WHERE p.project_id = $1`, [id]);
  if (!p.rows[0]) throw notFound('Project');

  const [crewRes, jadwalRes, alatRes, jadwalCrewRes, tagihanRes, summaryRes] = await Promise.all([
    query(`SELECT pc.crew_id, c.nama_crew, j.nama_jabatan, pc.peran, pc.honor, pc.status_bayar_honor, pc.tgl_bayar_honor
             FROM project_crew pc JOIN crew c USING (crew_id) JOIN jabatan j USING (jabatan_id)
            WHERE pc.project_id = $1 ORDER BY c.nama_crew`, [id]),
    query(`SELECT j.jadwal_id, j.tanggal, j.jam_mulai, j.jam_selesai, j.status, j.keterangan,
                  j.lokasi_id, l.nama_lokasi, l.kota, l.biaya_sewa
             FROM jadwal_syuting j JOIN lokasi l USING (lokasi_id)
            WHERE j.project_id = $1 ORDER BY j.tanggal, j.jam_mulai`, [id]),
    query(`SELECT jp.jadwal_id, jp.alat_id, a.kode_alat, a.nama_alat, jp.jumlah_unit
             FROM jadwal_peralatan jp JOIN peralatan a USING (alat_id)
             JOIN jadwal_syuting j USING (jadwal_id)
            WHERE j.project_id = $1 ORDER BY a.nama_alat`, [id]),
    query(`SELECT jc.jadwal_id, jc.crew_id, c.nama_crew, jc.call_time
             FROM jadwal_crew jc JOIN crew c USING (crew_id)
             JOIN jadwal_syuting j USING (jadwal_id)
            WHERE j.project_id = $1 ORDER BY c.nama_crew`, [id]),
    query(`SELECT v.*, t.project_id FROM v_status_tagihan v JOIN tagihan t USING (tagihan_id)
            WHERE t.project_id = $1 ORDER BY v.tgl_terbit, v.no_invoice`, [id]),
    query('SELECT * FROM v_ringkasan_project WHERE project_id = $1', [id]),
  ]);

  const jadwal = jadwalRes.rows.map((j) => ({
    ...j,
    crew: jadwalCrewRes.rows.filter((x) => x.jadwal_id === j.jadwal_id),
    peralatan: alatRes.rows.filter((x) => x.jadwal_id === j.jadwal_id),
  }));
  const project = p.rows[0];
  ok(res, {
    ...project,
    status_berikutnya: NEXT_STATUS[project.status],
    crew: crewRes.rows,
    jadwal,
    tagihan: tagihanRes.rows,
    ringkasan: summaryRes.rows[0],
  });
});

// Ringkasan biaya dan margin (F-16)
router.get('/:id/summary', authorize(...ALL), async (req, res) => {
  const { rows } = await query('SELECT * FROM v_ringkasan_project WHERE project_id = $1', [paramId(req)]);
  if (!rows[0]) throw notFound('Project');
  ok(res, rows[0]);
});

router.post('/', authorize('admin', 'produser'), async (req, res) => {
  const d = body(projectCreate, req);
  if (req.user.peran === 'produser') {
    if (d.produser_id && d.produser_id !== req.user.produser_id) {
      throw forbidden('Produser hanya bisa membuat project untuk dirinya sendiri');
    }
    d.produser_id = req.user.produser_id;
  } else if (!d.produser_id) {
    throw badRequest('produser_id wajib diisi');
  }
  const row = await withTransaction(req.user.user_id, async (c) => {
    // kode_project dan status 'draft' diisi oleh database (trigger)
    const { rows } = await c.query(
      `INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, tgl_selesai, nilai_project, catatan)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [d.judul_project, d.client_id, d.produser_id, d.jenis_id, d.tgl_mulai, d.tgl_selesai ?? null, d.nilai_project, d.catatan ?? null]);
    return rows[0];
  });
  created(res, row);
});

router.put('/:id', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const d = body(projectUpdate, req);
  if (req.user.peran === 'produser' && d.produser_id !== undefined && d.produser_id !== req.user.produser_id) {
    throw forbidden('Produser tidak bisa memindahkan project ke produser lain');
  }
  const entries = definedEntries(d);
  if (!entries.length) throw badRequest('Tidak ada data yang diubah');
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadProjectForWrite(c, req.user, id, { forUpdate: true });
    if (d.nilai_project !== undefined) {
      // Batasan yang belum dijaga trigger: nilai project tidak boleh di bawah total tagihan terbit
      const t = await c.query('SELECT COALESCE(SUM(jumlah_tagihan), 0) AS total FROM tagihan WHERE project_id = $1', [id]);
      if (d.nilai_project < t.rows[0].total) {
        throw badRequest(`[AB-12] Nilai project tidak boleh di bawah total tagihan yang sudah terbit (${t.rows[0].total})`);
      }
    }
    if (d.tgl_mulai !== undefined || d.tgl_selesai !== undefined) {
      // Jadwal yang sudah ada harus tetap di dalam rentang project (M6)
      const out = await c.query(
        `SELECT COUNT(*) AS n FROM jadwal_syuting j, project p
          WHERE j.project_id = $1 AND p.project_id = $1 AND j.status <> 'batal'
            AND (j.tanggal < COALESCE($2::date, p.tgl_mulai)
                 OR j.tanggal > COALESCE($3::date, p.tgl_selesai, 'infinity'::date))`,
        [id, d.tgl_mulai ?? null, d.tgl_selesai ?? null]);
      if (out.rows[0].n > 0) throw badRequest(`${out.rows[0].n} jadwal syuting berada di luar rentang tanggal baru`);
    }
    const sets = entries.map(([k], i) => `${k} = $${i + 2}`).join(', ');
    const { rows } = await c.query(`UPDATE project SET ${sets} WHERE project_id = $1 RETURNING *`, [id, ...entries.map(([, v]) => v)]);
    return rows[0];
  });
  ok(res, row);
});

// Ubah status sesuai alur (F-14). Validasi utama (alur, DP lunas, semua lunas) ada di trigger database.
router.patch('/:id/status', authorize('admin', 'produser', 'finance'), async (req, res) => {
  const id = paramId(req);
  const { status } = body(z.object({ status: z.enum(STATUS_PROJECT) }), req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadProjectForWrite(c, req.user, id, { forUpdate: true });
    const { rows } = await c.query('UPDATE project SET status = $2 WHERE project_id = $1 RETURNING *', [id, status]);
    return rows[0];
  });
  ok(res, { ...row, status_berikutnya: NEXT_STATUS[row.status] });
});

// Hapus permanen hanya admin. Jadwal & crew ikut terhapus (CASCADE), tagihan menahan (409).
router.delete('/:id', authorize('admin'), async (req, res) => {
  const id = paramId(req);
  const { rows } = await withTransaction(req.user.user_id, (c) =>
    c.query('DELETE FROM project WHERE project_id = $1 RETURNING project_id, kode_project', [id]));
  if (!rows[0]) throw notFound('Project');
  ok(res, rows[0]);
});

// ---------------------------------------------------------------------------
// Crew project (M5) dan honor (M9)
// ---------------------------------------------------------------------------
const crewCreate = z.object({
  crew_id: idParam,
  peran: z.string().trim().min(1, 'Wajib diisi').max(50),
  honor: money,
});

router.get('/:id/crews', authorize(...ALL), async (req, res) => {
  const { rows } = await query(
    `SELECT pc.project_id, pc.crew_id, c.nama_crew, j.nama_jabatan, pc.peran, pc.honor,
            pc.status_bayar_honor, pc.tgl_bayar_honor
       FROM project_crew pc JOIN crew c USING (crew_id) JOIN jabatan j USING (jabatan_id)
      WHERE pc.project_id = $1 ORDER BY c.nama_crew`, [paramId(req)]);
  ok(res, rows);
});

router.post('/:id/crews', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const d = body(crewCreate, req);
  const row = await withTransaction(req.user.user_id, async (c) => {
    const project = await loadProjectForWrite(c, req.user, id);
    if (['selesai', 'batal'].includes(project.status)) throw badRequest(`Project berstatus ${project.status}, crew tidak bisa ditambah`);
    const crew = await c.query('SELECT is_active FROM crew WHERE crew_id = $1', [d.crew_id]);
    if (!crew.rows[0]) throw notFound('Crew');
    if (!crew.rows[0].is_active) throw badRequest('Crew sudah nonaktif');
    // Satu crew satu kali per project: PK (project_id, crew_id) -> 409 DUPLICATE
    const { rows } = await c.query(
      'INSERT INTO project_crew (project_id, crew_id, peran, honor) VALUES ($1, $2, $3, $4) RETURNING *',
      [id, d.crew_id, d.peran, d.honor]);
    return rows[0];
  });
  created(res, row);
});

router.put('/:id/crews/:crewId', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const crewId = paramId(req, 'crewId');
  const d = body(z.object({ peran: crewCreate.shape.peran.optional(), honor: money.optional() }), req);
  const entries = definedEntries(d);
  if (!entries.length) throw badRequest('Tidak ada data yang diubah');
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadProjectForWrite(c, req.user, id);
    const sets = entries.map(([k], i) => `${k} = $${i + 3}`).join(', ');
    // trg_kunci_honor menolak perubahan honor yang sudah dibayar
    const { rows } = await c.query(
      `UPDATE project_crew SET ${sets} WHERE project_id = $1 AND crew_id = $2 RETURNING *`,
      [id, crewId, ...entries.map(([, v]) => v)]);
    if (!rows[0]) throw notFound('Crew di project ini');
    return rows[0];
  });
  ok(res, row);
});

router.delete('/:id/crews/:crewId', authorize('admin', 'produser'), async (req, res) => {
  const id = paramId(req);
  const crewId = paramId(req, 'crewId');
  const row = await withTransaction(req.user.user_id, async (c) => {
    await loadProjectForWrite(c, req.user, id);
    const cur = await c.query('SELECT status_bayar_honor FROM project_crew WHERE project_id = $1 AND crew_id = $2', [id, crewId]);
    if (!cur.rows[0]) throw notFound('Crew di project ini');
    if (cur.rows[0].status_bayar_honor) throw badRequest('[M9] Honor crew ini sudah dibayar, tidak bisa dihapus dari project');
    // Lepaskan juga penugasan crew di jadwal project ini
    await c.query(
      `DELETE FROM jadwal_crew jc USING jadwal_syuting j
        WHERE jc.jadwal_id = j.jadwal_id AND j.project_id = $1 AND jc.crew_id = $2`, [id, crewId]);
    const { rows } = await c.query('DELETE FROM project_crew WHERE project_id = $1 AND crew_id = $2 RETURNING project_id, crew_id', [id, crewId]);
    return rows[0];
  });
  ok(res, row);
});

// Tandai honor sudah/belum dibayar (F-33). Finance dan admin.
router.patch('/:id/crews/:crewId/pay', authorize('admin', 'finance'), async (req, res) => {
  const id = paramId(req);
  const crewId = paramId(req, 'crewId');
  const d = body(z.object({
    status_bayar_honor: z.boolean().default(true),
    tgl_bayar_honor: dateStr.optional(),
  }), req);
  const tgl = d.status_bayar_honor ? (d.tgl_bayar_honor ?? new Date().toISOString().slice(0, 10)) : null;
  const row = await withTransaction(req.user.user_id, async (c) => {
    const { rows } = await c.query(
      `UPDATE project_crew SET status_bayar_honor = $3, tgl_bayar_honor = $4
        WHERE project_id = $1 AND crew_id = $2 RETURNING *`,
      [id, crewId, d.status_bayar_honor, tgl]);
    if (!rows[0]) throw notFound('Crew di project ini');
    return rows[0];
  });
  ok(res, row);
});

export default router;
