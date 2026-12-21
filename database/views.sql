-- =====================================================================
-- views.sql  |  ProdHouse DB
-- Jalankan KETIGA (setelah functions.sql). Isi: 4 view + 1 materialized view.
-- Agregasi dipisah per CTE/subquery supaya JOIN tidak menggandakan baris.
-- =====================================================================

-- v_ringkasan_project: biaya dan estimasi margin tiap project (F-15, F-16)
-- Biaya sewa lokasi dihitung per jadwal syuting yang tidak batal (asumsi PRD 24).
CREATE OR REPLACE VIEW v_ringkasan_project AS
WITH honor AS (
  SELECT project_id, SUM(honor) AS total_honor, COUNT(*) AS jumlah_crew
  FROM project_crew GROUP BY project_id
), sewa AS (
  SELECT j.project_id, SUM(l.biaya_sewa) AS total_sewa_lokasi, COUNT(*) AS jumlah_jadwal
  FROM jadwal_syuting j JOIN lokasi l USING (lokasi_id)
  WHERE j.status <> 'batal'
  GROUP BY j.project_id
), keu AS (
  SELECT t.project_id,
         SUM(t.jumlah_tagihan) AS total_ditagih,
         COALESCE(SUM(b.dibayar), 0) AS total_dibayar
  FROM tagihan t
  LEFT JOIN (SELECT tagihan_id, SUM(jumlah) AS dibayar FROM pembayaran GROUP BY tagihan_id) b
         USING (tagihan_id)
  GROUP BY t.project_id
)
SELECT p.project_id, p.kode_project, p.judul_project, p.status,
       c.nama_client, COALESCE(c.perusahaan, '-') AS perusahaan,
       pr.nama_produser, jp.nama_jenis,
       p.tgl_mulai, p.tgl_selesai, p.nilai_project,
       COALESCE(h.jumlah_crew, 0)       AS jumlah_crew,
       COALESCE(h.total_honor, 0)       AS total_honor,
       COALESCE(s.jumlah_jadwal, 0)     AS jumlah_jadwal,
       COALESCE(s.total_sewa_lokasi, 0) AS total_sewa_lokasi,
       p.nilai_project - COALESCE(h.total_honor, 0) - COALESCE(s.total_sewa_lokasi, 0) AS estimasi_margin,
       COALESCE(k.total_ditagih, 0)     AS total_ditagih,
       COALESCE(k.total_dibayar, 0)     AS total_dibayar,
       COALESCE(k.total_ditagih, 0) - COALESCE(k.total_dibayar, 0) AS sisa_tagihan
FROM project p
JOIN client c        ON c.client_id   = p.client_id
JOIN produser pr     ON pr.produser_id = p.produser_id
JOIN jenis_project jp ON jp.jenis_id  = p.jenis_id
LEFT JOIN honor h ON h.project_id = p.project_id
LEFT JOIN sewa  s ON s.project_id = p.project_id
LEFT JOIN keu   k ON k.project_id = p.project_id;

-- v_status_tagihan: status tagihan "efektif" hari ini (terlambat dihitung saat dibaca)
CREATE OR REPLACE VIEW v_status_tagihan AS
SELECT t.tagihan_id, t.no_invoice, p.kode_project, p.judul_project,
       c.nama_client, t.tahap, t.jumlah_tagihan,
       COALESCE(b.dibayar, 0)                          AS total_dibayar,
       t.jumlah_tagihan - COALESCE(b.dibayar, 0)       AS sisa,
       t.tgl_terbit, t.jatuh_tempo,
       fn_status_tagihan(t.jumlah_tagihan, COALESCE(b.dibayar, 0), t.jatuh_tempo) AS status_efektif,
       CASE WHEN t.jatuh_tempo < CURRENT_DATE
                 AND COALESCE(b.dibayar, 0) < t.jumlah_tagihan
            THEN CURRENT_DATE - t.jatuh_tempo END      AS hari_terlambat
FROM tagihan t
JOIN project p ON p.project_id = t.project_id
JOIN client  c ON c.client_id  = p.client_id
LEFT JOIN (SELECT tagihan_id, SUM(jumlah) AS dibayar FROM pembayaran GROUP BY tagihan_id) b
       ON b.tagihan_id = t.tagihan_id;

-- v_jadwal_mendatang: jadwal aktif dari hari ini ke depan (dashboard F-05)
CREATE OR REPLACE VIEW v_jadwal_mendatang AS
SELECT j.jadwal_id, j.tanggal, j.jam_mulai, j.jam_selesai, j.status,
       p.kode_project, p.judul_project, l.nama_lokasi, l.kota,
       (SELECT COUNT(*) FROM jadwal_crew   jc WHERE jc.jadwal_id = j.jadwal_id) AS jumlah_crew,
       (SELECT COUNT(*) FROM jadwal_peralatan jp WHERE jp.jadwal_id = j.jadwal_id) AS jumlah_jenis_alat
FROM jadwal_syuting j
JOIN project p ON p.project_id = j.project_id
JOIN lokasi  l ON l.lokasi_id  = j.lokasi_id
WHERE j.tanggal >= CURRENT_DATE
  AND j.status IN ('terjadwal','ditunda')
ORDER BY j.tanggal, j.jam_mulai;

-- v_honor_crew: honor per crew per project (M9)
CREATE OR REPLACE VIEW v_honor_crew AS
SELECT c.crew_id, c.nama_crew, jb.nama_jabatan,
       p.project_id, p.kode_project, p.judul_project, p.status AS status_project,
       pc.peran, pc.honor, pc.status_bayar_honor, pc.tgl_bayar_honor,
       date_trunc('month', COALESCE(pc.tgl_bayar_honor, p.tgl_selesai, p.tgl_mulai))::DATE AS bulan
FROM project_crew pc
JOIN crew c        ON c.crew_id = pc.crew_id
JOIN jabatan jb    ON jb.jabatan_id = c.jabatan_id
JOIN project p     ON p.project_id = pc.project_id;

-- mv_pendapatan_bulanan: pendapatan (pembayaran diterima) per bulan dan jenis project.
-- Di-refresh manual: REFRESH MATERIALIZED VIEW CONCURRENTLY mv_pendapatan_bulanan;
CREATE MATERIALIZED VIEW mv_pendapatan_bulanan AS
SELECT date_trunc('month', b.tgl_bayar)::DATE AS bulan,
       jp.jenis_id, jp.nama_jenis,
       COUNT(*)            AS jumlah_pembayaran,
       SUM(b.jumlah)       AS total_pendapatan
FROM pembayaran b
JOIN tagihan t       ON t.tagihan_id = b.tagihan_id
JOIN project p       ON p.project_id = t.project_id
JOIN jenis_project jp ON jp.jenis_id = p.jenis_id
GROUP BY 1, jp.jenis_id, jp.nama_jenis
WITH DATA;

-- unique index wajib agar REFRESH ... CONCURRENTLY bisa dipakai
CREATE UNIQUE INDEX ux_mv_pendapatan ON mv_pendapatan_bulanan (bulan, jenis_id);
