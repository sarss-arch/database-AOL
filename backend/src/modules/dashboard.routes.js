// M2 – Dashboard (F-04..F-07). Angka keuangan hanya untuk admin dan finance.
import { Router } from 'express';
import { query } from '../db/pool.js';
import { ok } from '../utils/http.js';

const router = Router();

router.get('/', async (req, res) => {
  const canSeeFinance = ['admin', 'finance'].includes(req.user.peran);
  const isProduser = req.user.peran === 'produser';

  const tasks = {
    operasional: query(`
      SELECT
        (SELECT COUNT(*) FROM project WHERE status IN ('konfirmasi','pra_produksi','produksi','pasca_produksi')) AS project_aktif,
        (SELECT COUNT(*) FROM project WHERE status = 'draft') AS project_draft,
        (SELECT COUNT(*) FROM jadwal_syuting WHERE status IN ('terjadwal','ditunda')
            AND tanggal BETWEEN CURRENT_DATE AND CURRENT_DATE + 7) AS jadwal_7_hari,
        (SELECT COUNT(*) FROM peralatan WHERE kondisi <> 'baik') AS alat_tidak_siap,
        (SELECT COUNT(*) FROM project WHERE produser_id = $1 AND status NOT IN ('selesai','batal')) AS project_saya`,
      [isProduser ? req.user.produser_id : null]),
    jadwal: query(`
      SELECT * FROM v_jadwal_mendatang WHERE tanggal <= CURRENT_DATE + 7 LIMIT 20`),
    alatPenuh: query(`
      SELECT DISTINCT ON (a.alat_id) a.alat_id, a.kode_alat, a.nama_alat, a.stok, j.tanggal, j.jadwal_id,
             fn_stok_tersedia(a.alat_id, j.waktu) AS stok_tersedia
        FROM jadwal_syuting j
        JOIN jadwal_peralatan jp ON jp.jadwal_id = j.jadwal_id
        JOIN peralatan a ON a.alat_id = jp.alat_id
       WHERE j.status IN ('terjadwal','ditunda') AND j.tanggal BETWEEN CURRENT_DATE AND CURRENT_DATE + 7
         AND fn_stok_tersedia(a.alat_id, j.waktu) = 0
       ORDER BY a.alat_id, j.tanggal`),
    alatTidakSiap: query(`
      SELECT a.alat_id, a.kode_alat, a.nama_alat, a.kondisi FROM peralatan a WHERE a.kondisi <> 'baik' ORDER BY a.nama_alat`),
    perJenis: query(`
      SELECT jp.nama_jenis, COUNT(p.project_id) AS jumlah_project
        FROM jenis_project jp LEFT JOIN project p ON p.jenis_id = jp.jenis_id AND p.status <> 'batal'
       GROUP BY jp.jenis_id, jp.nama_jenis ORDER BY jumlah_project DESC`),
  };
  if (canSeeFinance) {
    Object.assign(tasks, {
      keuangan: query(`
        SELECT
          (SELECT COALESCE(SUM(jumlah), 0) FROM pembayaran
            WHERE date_trunc('month', tgl_bayar) = date_trunc('month', CURRENT_DATE)) AS pendapatan_bulan_ini,
          (SELECT COALESCE(SUM(sisa), 0) FROM v_status_tagihan WHERE status_efektif <> 'lunas') AS total_piutang,
          (SELECT COUNT(*) FROM v_status_tagihan WHERE status_efektif = 'terlambat') AS tagihan_terlambat,
          (SELECT COALESCE(SUM(pc.honor), 0) FROM project_crew pc JOIN project p USING (project_id)
            WHERE NOT pc.status_bayar_honor AND p.status <> 'batal') AS honor_belum_dibayar`),
      tagihanPeringatan: query(`
        SELECT tagihan_id, no_invoice, kode_project, nama_client, tahap, sisa, jatuh_tempo, status_efektif, hari_terlambat
          FROM v_status_tagihan
         WHERE status_efektif <> 'lunas' AND jatuh_tempo <= CURRENT_DATE + 7
         ORDER BY jatuh_tempo LIMIT 20`),
      pendapatanBulanan: query(`
        SELECT date_trunc('month', tgl_bayar)::date AS bulan, SUM(jumlah) AS total
          FROM pembayaran
         WHERE tgl_bayar >= date_trunc('month', CURRENT_DATE) - INTERVAL '11 months'
         GROUP BY 1 ORDER BY 1`),
    });
  }

  const keys = Object.keys(tasks);
  const results = Object.fromEntries((await Promise.all(Object.values(tasks))).map((r, i) => [keys[i], r.rows]));
  const kartuOperasional = { ...results.operasional[0] };
  if (!isProduser) delete kartuOperasional.project_saya;

  ok(res, {
    kartu: { ...kartuOperasional, ...(canSeeFinance ? results.keuangan[0] : {}) },
    jadwal_7_hari: results.jadwal,
    peringatan: {
      alat_stok_habis: results.alatPenuh,
      alat_tidak_siap: results.alatTidakSiap,
      ...(canSeeFinance ? { tagihan_jatuh_tempo: results.tagihanPeringatan } : {}),
    },
    grafik: {
      project_per_jenis: results.perJenis,
      ...(canSeeFinance ? { pendapatan_bulanan: results.pendapatanBulanan } : {}),
    },
  });
});

export default router;
