-- =====================================================================
-- queries.sql  |  ProdHouse DB  |  12 query kompleks untuk demo (PRD bagian 17)
-- Jalankan setelah dml.sql. Tanggal contoh bisa diganti sesuai kebutuhan demo.
-- Query 4 dan 5 memakai tanggal contoh 2026-12-12 (dua jadwal bersamaan di data dummy).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Q1. Ringkasan tiap project: client, produser, total honor, total sewa lokasi,
--     estimasi margin.  Teknik: multi JOIN, SUM, GROUP BY, CTE
-- ---------------------------------------------------------------------
WITH honor AS (
  SELECT project_id, SUM(honor) AS total_honor
  FROM project_crew
  GROUP BY project_id
), sewa AS (
  SELECT j.project_id, SUM(l.biaya_sewa) AS total_sewa
  FROM jadwal_syuting j
  JOIN lokasi l ON l.lokasi_id = j.lokasi_id
  WHERE j.status <> 'batal'                 -- jadwal batal tidak dikenai biaya sewa
  GROUP BY j.project_id
)
SELECT p.kode_project, p.judul_project, p.status,
       c.nama_client, pr.nama_produser,
       p.nilai_project,
       COALESCE(h.total_honor, 0) AS total_honor,
       COALESCE(s.total_sewa, 0)  AS total_sewa_lokasi,
       p.nilai_project - COALESCE(h.total_honor, 0) - COALESCE(s.total_sewa, 0) AS estimasi_margin,
       ROUND(100.0 * (p.nilai_project - COALESCE(h.total_honor, 0) - COALESCE(s.total_sewa, 0))
             / p.nilai_project, 1) AS margin_persen
FROM project p
JOIN client c     ON c.client_id   = p.client_id
JOIN produser pr  ON pr.produser_id = p.produser_id
LEFT JOIN honor h ON h.project_id  = p.project_id
LEFT JOIN sewa  s ON s.project_id  = p.project_id
ORDER BY p.kode_project;

-- ---------------------------------------------------------------------
-- Q2. Status tagihan dan sisa pembayaran tiap project.
--     Teknik: LEFT JOIN, COALESCE, CASE
-- ---------------------------------------------------------------------
SELECT p.kode_project, p.judul_project,
       COUNT(t.tagihan_id)                          AS jumlah_tagihan,
       COALESCE(SUM(t.jumlah_tagihan), 0)           AS total_ditagih,
       COALESCE(SUM(b.dibayar), 0)                  AS total_dibayar,
       COALESCE(SUM(t.jumlah_tagihan), 0) - COALESCE(SUM(b.dibayar), 0) AS sisa_tagihan,
       p.nilai_project - COALESCE(SUM(b.dibayar), 0) AS sisa_dari_nilai_project,
       CASE
         WHEN COUNT(t.tagihan_id) = 0                              THEN 'belum ditagih'
         WHEN COALESCE(SUM(b.dibayar), 0) = 0                      THEN 'belum ada pembayaran'
         WHEN COALESCE(SUM(b.dibayar), 0) >= p.nilai_project       THEN 'lunas penuh'
         WHEN COALESCE(SUM(b.dibayar), 0) >= SUM(t.jumlah_tagihan) THEN 'semua tagihan terbit sudah lunas'
         ELSE 'masih ada sisa'
       END AS status_keuangan
FROM project p
LEFT JOIN tagihan t ON t.project_id = p.project_id
LEFT JOIN (SELECT tagihan_id, SUM(jumlah) AS dibayar FROM pembayaran GROUP BY tagihan_id) b
       ON b.tagihan_id = t.tagihan_id
GROUP BY p.project_id, p.kode_project, p.judul_project, p.nilai_project
ORDER BY p.kode_project;

-- ---------------------------------------------------------------------
-- Q3. Tagihan terlambat dan berapa hari keterlambatannya.
--     Teknik: fungsi tanggal, WHERE, ORDER BY
-- ---------------------------------------------------------------------
SELECT t.no_invoice, p.kode_project, c.nama_client, t.tahap,
       t.jumlah_tagihan,
       t.jumlah_tagihan - COALESCE(b.dibayar, 0) AS sisa,
       t.jatuh_tempo,
       CURRENT_DATE - t.jatuh_tempo               AS hari_terlambat
FROM tagihan t
JOIN project p ON p.project_id = t.project_id
JOIN client  c ON c.client_id  = p.client_id
LEFT JOIN (SELECT tagihan_id, SUM(jumlah) AS dibayar FROM pembayaran GROUP BY tagihan_id) b
       ON b.tagihan_id = t.tagihan_id
WHERE t.jatuh_tempo < CURRENT_DATE
  AND COALESCE(b.dibayar, 0) < t.jumlah_tagihan
ORDER BY hari_terlambat DESC;

-- ---------------------------------------------------------------------
-- Q4a. Pembuktian trigger crew: pasangan jadwal yang waktunya beririsan dan
--      memakai crew yang sama. HARUS 0 BARIS karena trg_cek_bentrok_crew.
--      Teknik: self JOIN, operator range &&
-- ---------------------------------------------------------------------
SELECT c.nama_crew,
       j1.jadwal_id AS jadwal_a, j1.waktu AS waktu_a,
       j2.jadwal_id AS jadwal_b, j2.waktu AS waktu_b
FROM jadwal_crew a
JOIN jadwal_crew b       ON b.crew_id = a.crew_id AND a.jadwal_id < b.jadwal_id
JOIN jadwal_syuting j1   ON j1.jadwal_id = a.jadwal_id
JOIN jadwal_syuting j2   ON j2.jadwal_id = b.jadwal_id
JOIN crew c              ON c.crew_id = a.crew_id
WHERE j1.status <> 'batal' AND j2.status <> 'batal'
  AND j1.waktu && j2.waktu;

-- Q4b. Sebagai pembanding: jadwal yang memang berjalan bersamaan (lokasi berbeda),
--      lengkap dengan jumlah crew yang dipakai bersama (harus 0).
SELECT j1.jadwal_id AS jadwal_a, p1.kode_project AS project_a, l1.nama_lokasi AS lokasi_a,
       j2.jadwal_id AS jadwal_b, p2.kode_project AS project_b, l2.nama_lokasi AS lokasi_b,
       j1.waktu * j2.waktu AS irisan_waktu,
       (SELECT COUNT(*)
          FROM jadwal_crew x JOIN jadwal_crew y ON y.crew_id = x.crew_id
         WHERE x.jadwal_id = j1.jadwal_id AND y.jadwal_id = j2.jadwal_id) AS crew_dipakai_bersama
FROM jadwal_syuting j1
JOIN jadwal_syuting j2 ON j1.jadwal_id < j2.jadwal_id AND j1.waktu && j2.waktu
JOIN project p1 ON p1.project_id = j1.project_id
JOIN project p2 ON p2.project_id = j2.project_id
JOIN lokasi  l1 ON l1.lokasi_id  = j1.lokasi_id
JOIN lokasi  l2 ON l2.lokasi_id  = j2.lokasi_id
WHERE j1.status <> 'batal' AND j2.status <> 'batal';

-- ---------------------------------------------------------------------
-- Q5. Peralatan yang hampir habis pada tanggal tertentu (>= 80% stok terpakai).
--     Teknik: GROUP BY, HAVING, function fn_stok_tersedia
--     Ganti '2026-12-12' dengan tanggal yang ingin dicek.
-- ---------------------------------------------------------------------
SELECT a.kode_alat, a.nama_alat, a.stok,
       SUM(jp.jumlah_unit)                                         AS unit_terjadwal,
       fn_stok_tersedia(a.alat_id, tsrange('2026-12-12', '2026-12-13')) AS stok_tersedia,
       ROUND(100.0 * SUM(jp.jumlah_unit) / a.stok)                 AS persen_terpakai
FROM peralatan a
JOIN jadwal_peralatan jp ON jp.alat_id = a.alat_id
JOIN jadwal_syuting j    ON j.jadwal_id = jp.jadwal_id
WHERE j.tanggal = '2026-12-12' AND j.status <> 'batal'
GROUP BY a.alat_id, a.kode_alat, a.nama_alat, a.stok
HAVING SUM(jp.jumlah_unit) >= 0.8 * a.stok
ORDER BY persen_terpakai DESC, a.nama_alat;

-- ---------------------------------------------------------------------
-- Q6a. 5 alat yang paling sering dipakai.  Teknik: COUNT, ORDER BY, LIMIT
-- ---------------------------------------------------------------------
SELECT a.kode_alat, a.nama_alat, k.nama_kategori,
       COUNT(*)                AS jumlah_pemakaian,
       SUM(jp.jumlah_unit)     AS total_unit
FROM jadwal_peralatan jp
JOIN peralatan a      ON a.alat_id = jp.alat_id
JOIN kategori_alat k  ON k.kategori_id = a.kategori_id
JOIN jadwal_syuting j ON j.jadwal_id = jp.jadwal_id
WHERE j.status <> 'batal'
GROUP BY a.alat_id, a.kode_alat, a.nama_alat, k.nama_kategori
ORDER BY jumlah_pemakaian DESC, total_unit DESC, a.nama_alat
LIMIT 5;

-- Q6b. 5 lokasi yang paling sering dipakai
SELECT l.nama_lokasi, l.kota, COUNT(*) AS jumlah_jadwal,
       SUM(l.biaya_sewa) AS total_biaya_sewa
FROM jadwal_syuting j
JOIN lokasi l ON l.lokasi_id = j.lokasi_id
WHERE j.status <> 'batal'
GROUP BY l.lokasi_id, l.nama_lokasi, l.kota
ORDER BY jumlah_jadwal DESC, l.nama_lokasi
LIMIT 5;

-- ---------------------------------------------------------------------
-- Q7. Ranking crew berdasarkan jumlah project dan total honor.
--     Teknik: window function RANK() di atas CTE
-- ---------------------------------------------------------------------
WITH rekap AS (
  SELECT c.crew_id, c.nama_crew, jb.nama_jabatan,
         COUNT(pc.project_id) AS jumlah_project,
         SUM(pc.honor)        AS total_honor
  FROM crew c
  JOIN jabatan jb      ON jb.jabatan_id = c.jabatan_id
  JOIN project_crew pc ON pc.crew_id = c.crew_id
  JOIN project p       ON p.project_id = pc.project_id AND p.status <> 'batal'
  GROUP BY c.crew_id, c.nama_crew, jb.nama_jabatan
)
SELECT RANK() OVER (ORDER BY jumlah_project DESC, total_honor DESC) AS peringkat,
       nama_crew, nama_jabatan, jumlah_project, total_honor,
       RANK() OVER (PARTITION BY nama_jabatan ORDER BY total_honor DESC) AS peringkat_di_jabatan
FROM rekap
ORDER BY peringkat, nama_crew
LIMIT 10;

-- ---------------------------------------------------------------------
-- Q8. Client dengan total nilai project di atas rata-rata semua client.
--     Teknik: subquery, HAVING (project batal tidak dihitung)
-- ---------------------------------------------------------------------
SELECT c.nama_client, COALESCE(c.perusahaan, '(perorangan)') AS perusahaan,
       COUNT(p.project_id)   AS jumlah_project,
       SUM(p.nilai_project)  AS total_nilai
FROM client c
JOIN project p ON p.client_id = c.client_id AND p.status <> 'batal'
GROUP BY c.client_id, c.nama_client, c.perusahaan
HAVING SUM(p.nilai_project) > (
  SELECT AVG(total) FROM (
    SELECT SUM(nilai_project) AS total
    FROM project WHERE status <> 'batal'
    GROUP BY client_id
  ) per_client
)
ORDER BY total_nilai DESC;

-- ---------------------------------------------------------------------
-- Q9. Pendapatan (pembayaran diterima) per bulan dan total kumulatif sepanjang tahun.
--     Teknik: DATE_TRUNC, SUM() OVER
-- ---------------------------------------------------------------------
SELECT bulan,
       total_bulan,
       SUM(total_bulan) OVER (PARTITION BY EXTRACT(YEAR FROM bulan) ORDER BY bulan) AS kumulatif_tahun
FROM (
  SELECT DATE_TRUNC('month', tgl_bayar)::DATE AS bulan, SUM(jumlah) AS total_bulan
  FROM pembayaran
  GROUP BY 1
) per_bulan
ORDER BY bulan;

-- ---------------------------------------------------------------------
-- Q10. Jumlah dan nilai project per jenis project.  Teknik: GROUP BY, agregasi
-- ---------------------------------------------------------------------
SELECT jp.nama_jenis,
       COUNT(p.project_id)                                   AS jumlah_project,
       COUNT(*) FILTER (WHERE p.status = 'selesai')          AS selesai,
       COUNT(*) FILTER (WHERE p.status = 'batal')            AS batal,
       COALESCE(SUM(p.nilai_project), 0)                     AS total_nilai,
       ROUND(AVG(p.nilai_project), 0)                        AS rata_rata_nilai
FROM jenis_project jp
LEFT JOIN project p ON p.jenis_id = jp.jenis_id
GROUP BY jp.jenis_id, jp.nama_jenis
ORDER BY total_nilai DESC;

-- ---------------------------------------------------------------------
-- Q11. Crew yang belum pernah ikut project sama sekali.
--      Teknik: NOT EXISTS (alternatif LEFT JOIN ... IS NULL di bawahnya)
-- ---------------------------------------------------------------------
SELECT c.crew_id, c.nama_crew, jb.nama_jabatan, c.is_active
FROM crew c
JOIN jabatan jb ON jb.jabatan_id = c.jabatan_id
WHERE NOT EXISTS (SELECT 1 FROM project_crew pc WHERE pc.crew_id = c.crew_id)
ORDER BY c.crew_id;

-- Versi LEFT JOIN ... IS NULL (hasil harus sama)
SELECT c.crew_id, c.nama_crew
FROM crew c
LEFT JOIN project_crew pc ON pc.crew_id = c.crew_id
WHERE pc.crew_id IS NULL
ORDER BY c.crew_id;

-- ---------------------------------------------------------------------
-- Q12. Honor crew yang belum dibayar padahal semua tagihan project sudah lunas.
--      Teknik: JOIN bertingkat, filter status (NOT EXISTS pada tagihan belum lunas)
-- ---------------------------------------------------------------------
SELECT p.kode_project, p.judul_project, p.status AS status_project,
       c.nama_crew, pc.peran, pc.honor,
       SUM(pc.honor) OVER (PARTITION BY p.project_id) AS total_honor_belum_dibayar_project
FROM project_crew pc
JOIN project p ON p.project_id = pc.project_id
JOIN crew c    ON c.crew_id    = pc.crew_id
WHERE pc.status_bayar_honor = false
  AND p.status <> 'batal'
  AND EXISTS     (SELECT 1 FROM tagihan t WHERE t.project_id = p.project_id)
  AND NOT EXISTS (SELECT 1 FROM tagihan t WHERE t.project_id = p.project_id AND t.status <> 'lunas')
ORDER BY p.kode_project, pc.honor DESC;
