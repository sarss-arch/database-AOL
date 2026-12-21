// M10 – Laporan & analitik: 12 query kompleks (PRD bagian 17, database/queries.sql), filter tanggal, export CSV
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { authorize } from '../middleware/auth.js';
import { forbidden, notFound } from '../utils/httpError.js';
import { dateStr, ok } from '../utils/http.js';

const router = Router();

const KEUANGAN = ['admin', 'finance'];
const OPERASIONAL = ['admin', 'produser'];
const UMUM = ['admin', 'produser', 'finance'];

// Semua laporan menerima ?from=YYYY-MM-DD&to=YYYY-MM-DD (opsional) -> $1, $2.
// Laporan yang tidak memakai rentang tanggal tetap menyebut $1/$2 ("IS NULL OR TRUE")
// supaya PostgreSQL bisa menentukan tipe parameter.
const PAYMENTS_SUBQ = '(SELECT tagihan_id, SUM(jumlah) AS dibayar FROM pembayaran GROUP BY tagihan_id)';

export const REPORTS = {
  'ringkasan-project': {
    no: 'Q1', judul: 'Ringkasan biaya dan estimasi margin tiap project', roles: UMUM, filter: 'tgl_mulai project',
    sql: `
      WITH honor AS (SELECT project_id, SUM(honor) AS total_honor FROM project_crew GROUP BY project_id),
           sewa AS (SELECT j.project_id, SUM(l.biaya_sewa) AS total_sewa
                      FROM jadwal_syuting j JOIN lokasi l ON l.lokasi_id = j.lokasi_id
                     WHERE j.status <> 'batal' GROUP BY j.project_id)
      SELECT p.kode_project, p.judul_project, p.status, c.nama_client, pr.nama_produser, p.nilai_project,
             COALESCE(h.total_honor, 0) AS total_honor,
             COALESCE(s.total_sewa, 0)  AS total_sewa_lokasi,
             p.nilai_project - COALESCE(h.total_honor, 0) - COALESCE(s.total_sewa, 0) AS estimasi_margin,
             ROUND(100.0 * (p.nilai_project - COALESCE(h.total_honor, 0) - COALESCE(s.total_sewa, 0)) / p.nilai_project, 1) AS margin_persen
        FROM project p
        JOIN client c    ON c.client_id = p.client_id
        JOIN produser pr ON pr.produser_id = p.produser_id
        LEFT JOIN honor h ON h.project_id = p.project_id
        LEFT JOIN sewa  s ON s.project_id = p.project_id
       WHERE ($1::date IS NULL OR p.tgl_mulai >= $1) AND ($2::date IS NULL OR p.tgl_mulai <= $2)
       ORDER BY p.kode_project`,
  },
  'status-keuangan-project': {
    no: 'Q2', judul: 'Status tagihan dan sisa pembayaran tiap project', roles: KEUANGAN, filter: 'tgl_mulai project',
    sql: `
      SELECT p.kode_project, p.judul_project,
             COUNT(t.tagihan_id) AS jumlah_tagihan,
             COALESCE(SUM(t.jumlah_tagihan), 0) AS total_ditagih,
             COALESCE(SUM(b.dibayar), 0) AS total_dibayar,
             COALESCE(SUM(t.jumlah_tagihan), 0) - COALESCE(SUM(b.dibayar), 0) AS sisa_tagihan,
             p.nilai_project - COALESCE(SUM(b.dibayar), 0) AS sisa_dari_nilai_project,
             CASE
               WHEN COUNT(t.tagihan_id) = 0 THEN 'belum ditagih'
               WHEN COALESCE(SUM(b.dibayar), 0) = 0 THEN 'belum ada pembayaran'
               WHEN COALESCE(SUM(b.dibayar), 0) >= p.nilai_project THEN 'lunas penuh'
               WHEN COALESCE(SUM(b.dibayar), 0) >= SUM(t.jumlah_tagihan) THEN 'semua tagihan terbit sudah lunas'
               ELSE 'masih ada sisa'
             END AS status_keuangan
        FROM project p
        LEFT JOIN tagihan t ON t.project_id = p.project_id
        LEFT JOIN ${PAYMENTS_SUBQ} b ON b.tagihan_id = t.tagihan_id
       WHERE ($1::date IS NULL OR p.tgl_mulai >= $1) AND ($2::date IS NULL OR p.tgl_mulai <= $2)
       GROUP BY p.project_id, p.kode_project, p.judul_project, p.nilai_project
       ORDER BY p.kode_project`,
  },
  'tagihan-terlambat': {
    no: 'Q3', judul: 'Tagihan terlambat dan lama keterlambatannya', roles: KEUANGAN, filter: 'jatuh_tempo',
    sql: `
      SELECT t.no_invoice, p.kode_project, c.nama_client, t.tahap, t.jumlah_tagihan,
             t.jumlah_tagihan - COALESCE(b.dibayar, 0) AS sisa,
             t.jatuh_tempo, CURRENT_DATE - t.jatuh_tempo AS hari_terlambat
        FROM tagihan t
        JOIN project p ON p.project_id = t.project_id
        JOIN client  c ON c.client_id  = p.client_id
        LEFT JOIN ${PAYMENTS_SUBQ} b ON b.tagihan_id = t.tagihan_id
       WHERE t.jatuh_tempo < CURRENT_DATE AND COALESCE(b.dibayar, 0) < t.jumlah_tagihan
         AND ($1::date IS NULL OR t.jatuh_tempo >= $1) AND ($2::date IS NULL OR t.jatuh_tempo <= $2)
       ORDER BY hari_terlambat DESC`,
  },
  'bentrok-crew': {
    no: 'Q4a', judul: 'Pembuktian trigger: crew di dua jadwal yang beririsan (harus kosong)', roles: OPERASIONAL, filter: 'tanggal jadwal',
    sql: `
      SELECT c.nama_crew, j1.jadwal_id AS jadwal_a, j1.waktu::text AS waktu_a, j2.jadwal_id AS jadwal_b, j2.waktu::text AS waktu_b
        FROM jadwal_crew a
        JOIN jadwal_crew b     ON b.crew_id = a.crew_id AND a.jadwal_id < b.jadwal_id
        JOIN jadwal_syuting j1 ON j1.jadwal_id = a.jadwal_id
        JOIN jadwal_syuting j2 ON j2.jadwal_id = b.jadwal_id
        JOIN crew c            ON c.crew_id = a.crew_id
       WHERE j1.status <> 'batal' AND j2.status <> 'batal' AND j1.waktu && j2.waktu
         AND ($1::date IS NULL OR j1.tanggal >= $1) AND ($2::date IS NULL OR j1.tanggal <= $2)`,
  },
  'jadwal-bersamaan': {
    no: 'Q4b', judul: 'Jadwal yang berjalan bersamaan di lokasi berbeda', roles: OPERASIONAL, filter: 'tanggal jadwal',
    sql: `
      SELECT j1.jadwal_id AS jadwal_a, p1.kode_project AS project_a, l1.nama_lokasi AS lokasi_a,
             j2.jadwal_id AS jadwal_b, p2.kode_project AS project_b, l2.nama_lokasi AS lokasi_b,
             (j1.waktu * j2.waktu)::text AS irisan_waktu,
             (SELECT COUNT(*) FROM jadwal_crew x JOIN jadwal_crew y ON y.crew_id = x.crew_id
               WHERE x.jadwal_id = j1.jadwal_id AND y.jadwal_id = j2.jadwal_id) AS crew_dipakai_bersama
        FROM jadwal_syuting j1
        JOIN jadwal_syuting j2 ON j1.jadwal_id < j2.jadwal_id AND j1.waktu && j2.waktu
        JOIN project p1 ON p1.project_id = j1.project_id
        JOIN project p2 ON p2.project_id = j2.project_id
        JOIN lokasi  l1 ON l1.lokasi_id  = j1.lokasi_id
        JOIN lokasi  l2 ON l2.lokasi_id  = j2.lokasi_id
       WHERE j1.status <> 'batal' AND j2.status <> 'batal'
         AND ($1::date IS NULL OR j1.tanggal >= $1) AND ($2::date IS NULL OR j1.tanggal <= $2)`,
  },
  'alat-hampir-habis': {
    no: 'Q5', judul: 'Peralatan hampir habis (>= 80% stok terpakai) pada tanggal tertentu', roles: OPERASIONAL,
    filter: 'tanggal (pakai ?tanggal=YYYY-MM-DD, default hari ini)', usesTanggal: true,
    sql: `
      SELECT a.kode_alat, a.nama_alat, a.stok,
             SUM(jp.jumlah_unit) AS unit_terjadwal,
             fn_stok_tersedia(a.alat_id, tsrange($3::date, $3::date + 1)) AS stok_tersedia,
             ROUND(100.0 * SUM(jp.jumlah_unit) / NULLIF(a.stok, 0)) AS persen_terpakai
        FROM peralatan a
        JOIN jadwal_peralatan jp ON jp.alat_id = a.alat_id
        JOIN jadwal_syuting j    ON j.jadwal_id = jp.jadwal_id
       WHERE j.tanggal = $3::date AND j.status <> 'batal'
         AND ($1::date IS NULL OR TRUE) AND ($2::date IS NULL OR TRUE)
       GROUP BY a.alat_id, a.kode_alat, a.nama_alat, a.stok
      HAVING SUM(jp.jumlah_unit) >= 0.8 * a.stok
       ORDER BY persen_terpakai DESC, a.nama_alat`,
  },
  'alat-terpopuler': {
    no: 'Q6a', judul: '5 alat yang paling sering dipakai', roles: OPERASIONAL, filter: 'tanggal jadwal',
    sql: `
      SELECT a.kode_alat, a.nama_alat, k.nama_kategori, COUNT(*) AS jumlah_pemakaian, SUM(jp.jumlah_unit) AS total_unit
        FROM jadwal_peralatan jp
        JOIN peralatan a      ON a.alat_id = jp.alat_id
        JOIN kategori_alat k  ON k.kategori_id = a.kategori_id
        JOIN jadwal_syuting j ON j.jadwal_id = jp.jadwal_id
       WHERE j.status <> 'batal'
         AND ($1::date IS NULL OR j.tanggal >= $1) AND ($2::date IS NULL OR j.tanggal <= $2)
       GROUP BY a.alat_id, a.kode_alat, a.nama_alat, k.nama_kategori
       ORDER BY jumlah_pemakaian DESC, total_unit DESC, a.nama_alat
       LIMIT 5`,
  },
  'lokasi-terpopuler': {
    no: 'Q6b', judul: '5 lokasi yang paling sering dipakai', roles: OPERASIONAL, filter: 'tanggal jadwal',
    sql: `
      SELECT l.nama_lokasi, l.kota, COUNT(*) AS jumlah_jadwal, SUM(l.biaya_sewa) AS total_biaya_sewa
        FROM jadwal_syuting j JOIN lokasi l ON l.lokasi_id = j.lokasi_id
       WHERE j.status <> 'batal'
         AND ($1::date IS NULL OR j.tanggal >= $1) AND ($2::date IS NULL OR j.tanggal <= $2)
       GROUP BY l.lokasi_id, l.nama_lokasi, l.kota
       ORDER BY jumlah_jadwal DESC, l.nama_lokasi
       LIMIT 5`,
  },
  'ranking-crew': {
    no: 'Q7', judul: 'Ranking crew berdasarkan jumlah project dan total honor', roles: UMUM, filter: 'tgl_mulai project',
    sql: `
      WITH rekap AS (
        SELECT c.crew_id, c.nama_crew, jb.nama_jabatan, COUNT(pc.project_id) AS jumlah_project, SUM(pc.honor) AS total_honor
          FROM crew c
          JOIN jabatan jb      ON jb.jabatan_id = c.jabatan_id
          JOIN project_crew pc ON pc.crew_id = c.crew_id
          JOIN project p       ON p.project_id = pc.project_id AND p.status <> 'batal'
         WHERE ($1::date IS NULL OR p.tgl_mulai >= $1) AND ($2::date IS NULL OR p.tgl_mulai <= $2)
         GROUP BY c.crew_id, c.nama_crew, jb.nama_jabatan)
      SELECT RANK() OVER (ORDER BY jumlah_project DESC, total_honor DESC) AS peringkat,
             nama_crew, nama_jabatan, jumlah_project, total_honor,
             RANK() OVER (PARTITION BY nama_jabatan ORDER BY total_honor DESC) AS peringkat_di_jabatan
        FROM rekap
       ORDER BY peringkat, nama_crew
       LIMIT 10`,
  },
  'client-teratas': {
    no: 'Q8', judul: 'Client dengan total nilai project di atas rata-rata', roles: KEUANGAN, filter: 'tgl_mulai project',
    sql: `
      WITH p AS (SELECT * FROM project WHERE status <> 'batal'
                   AND ($1::date IS NULL OR tgl_mulai >= $1) AND ($2::date IS NULL OR tgl_mulai <= $2))
      SELECT c.nama_client, COALESCE(c.perusahaan, '(perorangan)') AS perusahaan,
             COUNT(p.project_id) AS jumlah_project, SUM(p.nilai_project) AS total_nilai
        FROM client c JOIN p ON p.client_id = c.client_id
       GROUP BY c.client_id, c.nama_client, c.perusahaan
      HAVING SUM(p.nilai_project) > (SELECT AVG(total) FROM (SELECT SUM(nilai_project) AS total FROM p GROUP BY client_id) x)
       ORDER BY total_nilai DESC`,
  },
  'pendapatan-bulanan': {
    no: 'Q9', judul: 'Pendapatan per bulan dan total kumulatif per tahun', roles: KEUANGAN, filter: 'tgl_bayar',
    sql: `
      SELECT bulan, total_bulan,
             SUM(total_bulan) OVER (PARTITION BY EXTRACT(YEAR FROM bulan) ORDER BY bulan) AS kumulatif_tahun
        FROM (SELECT DATE_TRUNC('month', tgl_bayar)::date AS bulan, SUM(jumlah) AS total_bulan
                FROM pembayaran
               WHERE ($1::date IS NULL OR tgl_bayar >= $1) AND ($2::date IS NULL OR tgl_bayar <= $2)
               GROUP BY 1) per_bulan
       ORDER BY bulan`,
  },
  'project-per-jenis': {
    no: 'Q10', judul: 'Jumlah dan nilai project per jenis project', roles: UMUM, filter: 'tgl_mulai project',
    sql: `
      SELECT jp.nama_jenis,
             COUNT(p.project_id) AS jumlah_project,
             COUNT(p.project_id) FILTER (WHERE p.status = 'selesai') AS selesai,
             COUNT(p.project_id) FILTER (WHERE p.status = 'batal') AS batal,
             COALESCE(SUM(p.nilai_project), 0) AS total_nilai,
             ROUND(AVG(p.nilai_project), 0) AS rata_rata_nilai
        FROM jenis_project jp
        LEFT JOIN project p ON p.jenis_id = jp.jenis_id
              AND ($1::date IS NULL OR p.tgl_mulai >= $1) AND ($2::date IS NULL OR p.tgl_mulai <= $2)
       GROUP BY jp.jenis_id, jp.nama_jenis
       ORDER BY total_nilai DESC`,
  },
  'crew-tanpa-project': {
    no: 'Q11', judul: 'Crew yang belum pernah ikut project', roles: OPERASIONAL, filter: '-',
    sql: `
      SELECT c.crew_id, c.nama_crew, jb.nama_jabatan, c.is_active
        FROM crew c JOIN jabatan jb ON jb.jabatan_id = c.jabatan_id
       WHERE NOT EXISTS (SELECT 1 FROM project_crew pc WHERE pc.crew_id = c.crew_id)
         AND ($1::date IS NULL OR TRUE) AND ($2::date IS NULL OR TRUE)
       ORDER BY c.crew_id`,
  },
  'honor-belum-dibayar': {
    no: 'Q12', judul: 'Honor crew belum dibayar padahal semua tagihan project sudah lunas', roles: KEUANGAN, filter: 'tgl_mulai project',
    sql: `
      SELECT p.kode_project, p.judul_project, p.status AS status_project, c.nama_crew, pc.peran, pc.honor,
             SUM(pc.honor) OVER (PARTITION BY p.project_id) AS total_honor_belum_dibayar_project
        FROM project_crew pc
        JOIN project p ON p.project_id = pc.project_id
        JOIN crew c    ON c.crew_id    = pc.crew_id
       WHERE pc.status_bayar_honor = false AND p.status <> 'batal'
         AND EXISTS     (SELECT 1 FROM tagihan t WHERE t.project_id = p.project_id)
         AND NOT EXISTS (SELECT 1 FROM tagihan t WHERE t.project_id = p.project_id AND t.status <> 'lunas')
         AND ($1::date IS NULL OR p.tgl_mulai >= $1) AND ($2::date IS NULL OR p.tgl_mulai <= $2)
       ORDER BY p.kode_project, pc.honor DESC`,
  },
  'pendapatan-per-jenis': {
    no: 'MV', judul: 'Pendapatan per bulan dan jenis project (materialized view)', roles: KEUANGAN, filter: 'bulan',
    sql: `
      SELECT bulan, nama_jenis, jumlah_pembayaran, total_pendapatan
        FROM mv_pendapatan_bulanan
       WHERE ($1::date IS NULL OR bulan >= date_trunc('month', $1::date)) AND ($2::date IS NULL OR bulan <= $2)
       ORDER BY bulan, nama_jenis`,
  },
};

const filterSchema = z.object({ from: dateStr.optional(), to: dateStr.optional(), tanggal: dateStr.optional() });

async function runReport(name, req) {
  const r = REPORTS[name];
  if (!r) throw notFound('Laporan');
  if (!r.roles.includes(req.user.peran)) throw forbidden('Anda tidak punya akses ke laporan ini');
  const f = filterSchema.parse(req.query);
  const params = [f.from ?? null, f.to ?? null];
  if (r.usesTanggal) params.push(f.tanggal ?? new Date().toISOString().slice(0, 10));
  const { rows, fields } = await query(r.sql, params);
  return { meta: r, rows, columns: fields.map((x) => x.name) };
}

function toCsv(columns, rows) {
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    const s = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [columns.join(','), ...rows.map((row) => columns.map((c) => esc(row[c])).join(','))].join('\r\n');
}

// Daftar laporan yang boleh diakses peran ini (untuk menu halaman Laporan)
router.get('/', (req, res) => {
  const list = Object.entries(REPORTS)
    .filter(([, r]) => r.roles.includes(req.user.peran))
    .map(([name, r]) => ({ nama: name, no: r.no, judul: r.judul, filter: r.filter }));
  ok(res, list);
});

// Refresh materialized view laporan pendapatan (F-10 / M10)
router.post('/refresh', authorize(...KEUANGAN), async (req, res) => {
  await withTransaction(req.user.user_id, (c) => c.query('REFRESH MATERIALIZED VIEW CONCURRENTLY mv_pendapatan_bulanan'));
  ok(res, { refreshed: 'mv_pendapatan_bulanan', at: new Date().toISOString() });
});

router.get('/:name', async (req, res) => {
  const { meta, rows, columns } = await runReport(req.params.name, req);
  ok(res, rows, { no: meta.no, judul: meta.judul, filter: meta.filter, columns, total: rows.length });
});

router.get('/:name/export', async (req, res) => {
  const { columns, rows } = await runReport(req.params.name, req);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-${req.params.name}-${stamp}.csv"`);
  // BOM agar Excel membaca UTF-8 dengan benar
  res.send(`\uFEFF${toCsv(columns, rows)}`);
});

export default router;
