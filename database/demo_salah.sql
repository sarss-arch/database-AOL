-- =====================================================================
-- demo_salah.sql  |  ProdHouse DB  |  skrip demo input yang SENGAJA SALAH (PRD 17 dan 19.1)
-- Jalankan setelah dml.sql, mis.:  psql -d prodhouse -f demo_salah.sql
-- Seluruh skrip dibungkus BEGIN ... ROLLBACK, jadi data dummy tidak berubah.
-- Setiap skenario mencetak NOTICE: "DITOLAK" = constraint/trigger bekerja.
-- (Di pgAdmin lihat tab Messages.)
-- =====================================================================
BEGIN;

-- Pembantu: jalankan satu perintah dan laporkan hasilnya tanpa menghentikan skrip
CREATE FUNCTION pg_temp.coba(p_kode TEXT, p_sql TEXT) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE NOTICE '% -> BERHASIL DISIMPAN (tidak seharusnya!)', p_kode;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '% -> DITOLAK  [%]  %', p_kode, SQLSTATE, SQLERRM;
END $$;

\echo '=== TD-01: tgl_selesai sebelum tgl_mulai (CHECK, AB-15) ==='
SELECT pg_temp.coba('TD-01', $q$
  INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, tgl_selesai, nilai_project)
  VALUES ('Project salah tanggal', 1, 1, 1, '2027-03-10', '2027-03-01', 50000000)
$q$);

\echo '=== TD-02: dua jadwal di lokasi sama dengan jam beririsan (EXCLUDE, AB-07) ==='
-- Jadwal #1 memakai Studio Kemang A pada 2026-03-09 07:00-17:00
SELECT pg_temp.coba('TD-02', $q$
  INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
  VALUES (2, 1, '2026-03-09', '10:00', '12:00')
$q$);

\echo '=== TD-03: alokasi alat melebihi stok di waktu yang sama (trigger stok, AB-09) ==='
-- Sony FX6 (stok 2) sudah dipakai 2 unit oleh dua jadwal pada 2026-12-12
DO $$
DECLARE v_jadwal INT;
BEGIN
  BEGIN
    INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
    VALUES (7, 3, '2026-12-12', '10:00', '12:00') RETURNING jadwal_id INTO v_jadwal;
    INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (v_jadwal, 1, 1);
    RAISE NOTICE 'TD-03 -> BERHASIL DISIMPAN (tidak seharusnya!)';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TD-03 -> DITOLAK  [%]  %', SQLSTATE, SQLERRM;
  END;
END $$;

\echo '=== TD-04: alokasi alat berkondisi maintenance/rusak (AB-10) ==='
SELECT pg_temp.coba('TD-04a (maintenance)', $q$
  INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (36, 4, 1)   -- ARRI Alexa Mini
$q$);
SELECT pg_temp.coba('TD-04b (rusak)', $q$
  INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (36, 10, 1)  -- Atlas Orion
$q$);

\echo '=== TD-05: crew ditugaskan di dua jadwal yang beririsan (trigger crew, AB-08) ==='
-- Ambil satu crew yang bertugas di jadwal #21 (2026-12-12 08:00-17:00), lalu tugaskan
-- ke jadwal baru di lokasi lain pada jam yang beririsan.
DO $$
DECLARE v_jadwal INT; v_crew INT;
BEGIN
  SELECT crew_id INTO v_crew FROM jadwal_crew WHERE jadwal_id = 21 ORDER BY crew_id LIMIT 1;
  BEGIN
    INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
    VALUES (7, 3, '2026-12-12', '10:00', '12:00') RETURNING jadwal_id INTO v_jadwal;
    INSERT INTO jadwal_crew (jadwal_id, crew_id) VALUES (v_jadwal, v_crew);
    RAISE NOTICE 'TD-05 -> BERHASIL DISIMPAN (tidak seharusnya!)';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TD-05 -> DITOLAK  [%]  %', SQLSTATE, SQLERRM;
  END;
END $$;

\echo '=== TD-06: total tagihan melebihi nilai project (AB-12) ==='
-- Project 1 sudah ditagih 100% dari nilainya
SELECT pg_temp.coba('TD-06', $q$
  INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
  VALUES (1, 'termin', 1000000, CURRENT_DATE + 14)
$q$);

\echo '=== TD-07: pembayaran penuh -> status tagihan otomatis "lunas" (berhasil) ==='
DO $$
DECLARE v_tagihan INT; v_status status_tagihan; v_no TEXT;
BEGIN
  INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
  VALUES (11, 'dp', 27000000, CURRENT_DATE + 14) RETURNING tagihan_id, no_invoice, status INTO v_tagihan, v_no, v_status;
  RAISE NOTICE 'TD-07 tagihan % dibuat, status awal: %', v_no, v_status;
  CALL sp_catat_pembayaran(v_tagihan, CURRENT_DATE, 10000000, 'transfer', 'TRF-DEMO-1');
  SELECT status INTO v_status FROM tagihan WHERE tagihan_id = v_tagihan;
  RAISE NOTICE 'TD-07 setelah bayar sebagian: %  (harapan: sebagian)', v_status;
  CALL sp_catat_pembayaran(v_tagihan, CURRENT_DATE, 17000000, 'transfer', 'TRF-DEMO-2');
  SELECT status INTO v_status FROM tagihan WHERE tagihan_id = v_tagihan;
  RAISE NOTICE 'TD-07 setelah bayar penuh: %  (harapan: lunas)', v_status;
END $$;

\echo '=== TD-08: ubah status ke "produksi" sebelum DP lunas (AB-13), dan alur status lain ==='
DO $$
DECLARE v_proj INT;
BEGIN
  INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, tgl_selesai, nilai_project)
  VALUES ('Project uji status', 1, 1, 1, '2027-05-01', '2027-06-01', 100000000) RETURNING project_id INTO v_proj;
  UPDATE project SET status = 'konfirmasi'   WHERE project_id = v_proj;
  UPDATE project SET status = 'pra_produksi' WHERE project_id = v_proj;
  INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
  VALUES (v_proj, 'dp', 30000000, CURRENT_DATE + 14);          -- DP belum dibayar
  BEGIN
    UPDATE project SET status = 'produksi' WHERE project_id = v_proj;
    RAISE NOTICE 'TD-08 -> BERHASIL DISIMPAN (tidak seharusnya!)';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TD-08 (produksi tanpa DP lunas) -> DITOLAK  [%]  %', SQLSTATE, SQLERRM;
  END;
  BEGIN
    UPDATE project SET status = 'selesai' WHERE project_id = v_proj;
    RAISE NOTICE 'E-05 -> BERHASIL DISIMPAN (tidak seharusnya!)';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'E-05 (lompat pra_produksi -> selesai) -> DITOLAK  [%]  %', SQLSTATE, SQLERRM;
  END;
END $$;

-- Project 5 (produksi) -> pasca_produksi valid, tetapi "selesai" ditolak karena masih ada tagihan belum lunas (AB-14)
UPDATE project SET status = 'pasca_produksi' WHERE project_id = 5;
SELECT pg_temp.coba('E-06 (selesai tapi tagihan belum lunas, AB-14)', $q$
  UPDATE project SET status = 'selesai' WHERE project_id = 5
$q$);

\echo '=== TD-09: hapus client yang punya project (FK RESTRICT, AB-16) ==='
SELECT pg_temp.coba('TD-09', $q$ DELETE FROM client WHERE client_id = 1 $q$);

\echo '=== TD-10: hapus project -> jadwal dan crew ikut terhapus (CASCADE), tagihan menahan ==='
DO $$
DECLARE v_proj INT; v_jadwal INT; n_jadwal INT; n_crew INT;
BEGIN
  INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, nilai_project)
  VALUES ('Project uji hapus', 2, 2, 2, '2027-07-01', 40000000) RETURNING project_id INTO v_proj;
  INSERT INTO project_crew (project_id, crew_id, peran, honor) VALUES (v_proj, 1, 'Sutradara', 5000000);
  INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
  VALUES (v_proj, 2, '2027-07-05', '08:00', '12:00') RETURNING jadwal_id INTO v_jadwal;
  DELETE FROM project WHERE project_id = v_proj;
  SELECT COUNT(*) INTO n_jadwal FROM jadwal_syuting WHERE project_id = v_proj;
  SELECT COUNT(*) INTO n_crew   FROM project_crew   WHERE project_id = v_proj;
  RAISE NOTICE 'TD-10a project tanpa tagihan dihapus. Sisa jadwal: %, sisa project_crew: %  (harapan: 0 dan 0)', n_jadwal, n_crew;
END $$;
SELECT pg_temp.coba('TD-10b (project yang sudah punya tagihan)', $q$ DELETE FROM project WHERE project_id = 1 $q$);

\echo '=== TD-11: update nilai project tercatat di audit_log ==='
SELECT set_config('app.user_id', '1', false);      -- user yang sedang login (diset backend per request)
UPDATE project SET nilai_project = 95000000 WHERE project_id = 11;
SELECT log_id, nama_tabel, aksi, record_id,
       data_lama ->> 'nilai_project' AS nilai_lama,
       data_baru ->> 'nilai_project' AS nilai_baru,
       user_id, waktu
FROM audit_log
WHERE nama_tabel = 'project' AND record_id = 11 AND aksi = 'UPDATE'
ORDER BY log_id DESC LIMIT 1;

\echo '=== TD-12: transaksi pembayaran gagal di tengah -> semua dibatalkan ==='
DO $$
DECLARE sebelum NUMERIC; sesudah NUMERIC;
BEGIN
  SELECT COALESCE(SUM(jumlah),0) INTO sebelum FROM pembayaran WHERE tagihan_id = 20;  -- termin project 7 (sebagian, sisa 26 jt)
  BEGIN
    CALL sp_catat_pembayaran(20, CURRENT_DATE, 1000000, 'transfer', 'TRF-OK');          -- langkah 1: valid
    CALL sp_catat_pembayaran(20, CURRENT_DATE, 999000000, 'transfer', 'TRF-GAGAL');     -- langkah 2: melebihi tagihan
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'TD-12 langkah 2 gagal: %', SQLERRM;
  END;
  SELECT COALESCE(SUM(jumlah),0) INTO sesudah FROM pembayaran WHERE tagihan_id = 20;
  RAISE NOTICE 'TD-12 total pembayaran tagihan 20 sebelum: %, sesudah: %  (harapan: sama, langkah 1 ikut dibatalkan)', sebelum, sesudah;
END $$;

\echo '=== Uji tambahan ==='
SELECT pg_temp.coba('E-01 (honor yang sudah dibayar diubah)', $q$
  UPDATE project_crew SET honor = honor + 1000000
  WHERE project_id = 1 AND status_bayar_honor = true
$q$);
SELECT pg_temp.coba('E-02 (email client duplikat, UNIQUE)', $q$
  INSERT INTO client (nama_client, no_telp, email) VALUES ('Duplikat', '081200000000', 'andini@segaralami.co.id')
$q$);
SELECT pg_temp.coba('E-03 (pembayaran melebihi tagihan)', $q$
  INSERT INTO pembayaran (tagihan_id, tgl_bayar, jumlah, metode) VALUES (17, CURRENT_DATE, 500000000, 'transfer')
$q$);
SELECT pg_temp.coba('E-04 (jam selesai <= jam mulai, CHECK)', $q$
  INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
  VALUES (8, 2, '2027-01-20', '15:00', '09:00')
$q$);
SELECT pg_temp.coba('E-07 (honor dibayar tanpa tanggal bayar, CHECK)', $q$
  UPDATE project_crew SET status_bayar_honor = true, tgl_bayar_honor = NULL
  WHERE project_id = 8 AND crew_id = (SELECT crew_id FROM project_crew WHERE project_id = 8 LIMIT 1)
$q$);

ROLLBACK;   -- seluruh perubahan demo dibatalkan
\echo '=== Selesai: semua perubahan demo di-ROLLBACK ==='
