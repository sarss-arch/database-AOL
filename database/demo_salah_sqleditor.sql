-- =====================================================================
-- demo_salah_sqleditor.sql | ProdHouse DB | versi untuk SQL Editor Supabase (tanpa perintah psql)
-- Jalankan setelah dml.sql. Tempel SELURUH isi file, klik Run (jika muncul dialog, pilih Run query).
-- Hasil: SATU tabel di bawah (kode skenario + hasil). DITOLAK = aturan bekerja.
-- Setiap skenario dijalankan di "sandbox" yang otomatis dibatalkan, jadi data dummy TIDAK berubah.
-- (File demo_salah.sql tetap dipakai untuk psql/pgAdmin dengan pesan NOTICE.)
-- =====================================================================

DO $$ BEGIN
  DROP TABLE IF EXISTS pg_temp.hasil;
  EXECUTE 'CREATE TEMP TABLE hasil (no serial PRIMARY KEY, kode text, keterangan text)';
END $$;

-- Pembantu: jalankan satu perintah di sandbox lalu catat hasilnya (perubahan selalu dibatalkan)
CREATE OR REPLACE FUNCTION pg_temp.coba(p_kode TEXT, p_sql TEXT) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  BEGIN
    EXECUTE p_sql;
    v := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    RAISE EXCEPTION USING ERRCODE = 'XX999', MESSAGE = 'sandbox';
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> 'XX999' THEN v := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM; END IF;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES (p_kode, v);
END $$;

INSERT INTO pg_temp.hasil (kode, keterangan)
SELECT 'CEK-AWAL', (SELECT count(*) FROM project) || ' project, ' || (SELECT count(*) FROM jadwal_syuting)
       || ' jadwal, ' || (SELECT count(*) FROM tagihan) || ' tagihan, ' || (SELECT count(*) FROM pembayaran) || ' pembayaran';

-- TD-01: tgl_selesai sebelum tgl_mulai (CHECK, AB-15)
SELECT pg_temp.coba('TD-01 tgl_selesai < tgl_mulai (CHECK)', $q$
  INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, tgl_selesai, nilai_project)
  VALUES ('Project salah tanggal', 1, 1, 1, '2027-03-10', '2027-03-01', 50000000)
$q$);

-- TD-02: dua jadwal di lokasi sama dengan jam beririsan (EXCLUDE, AB-07)
SELECT pg_temp.coba('TD-02 jadwal lokasi bentrok (EXCLUDE)', $q$
  INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
  VALUES (2, 1, '2026-03-09', '10:00', '12:00')
$q$);

-- TD-03: alokasi alat melebihi stok (trigger stok, AB-09)
DO $$
DECLARE v_jadwal INT; msg TEXT;
BEGIN
  BEGIN
    BEGIN
      INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
      VALUES (7, 3, '2026-12-12', '10:00', '12:00') RETURNING jadwal_id INTO v_jadwal;
      INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (v_jadwal, 1, 1);
      msg := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    EXCEPTION WHEN OTHERS THEN
      msg := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM;
    END;
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-03 stok alat melebihi (trigger)', msg);
END $$;

-- TD-04: alat berkondisi maintenance / rusak (AB-10)
SELECT pg_temp.coba('TD-04a alat maintenance', $q$
  INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (36, 4, 1)
$q$);
SELECT pg_temp.coba('TD-04b alat rusak', $q$
  INSERT INTO jadwal_peralatan (jadwal_id, alat_id, jumlah_unit) VALUES (36, 10, 1)
$q$);

-- TD-05: crew di dua jadwal beririsan (trigger crew, AB-08)
DO $$
DECLARE v_jadwal INT; v_crew INT; msg TEXT;
BEGIN
  SELECT crew_id INTO v_crew FROM jadwal_crew WHERE jadwal_id = 21 ORDER BY crew_id LIMIT 1;
  BEGIN
    BEGIN
      INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
      VALUES (7, 3, '2026-12-12', '10:00', '12:00') RETURNING jadwal_id INTO v_jadwal;
      INSERT INTO jadwal_crew (jadwal_id, crew_id) VALUES (v_jadwal, v_crew);
      msg := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    EXCEPTION WHEN OTHERS THEN
      msg := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM;
    END;
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-05 crew bentrok (trigger)', msg);
END $$;

-- TD-06: total tagihan melebihi nilai project (AB-12)
SELECT pg_temp.coba('TD-06 tagihan melebihi nilai project', $q$
  INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
  VALUES (1, 'termin', 1000000, CURRENT_DATE + 14)
$q$);

-- TD-07: pembayaran bertahap -> status tagihan otomatis (skenario BERHASIL)
DO $$
DECLARE v_tagihan INT; v_status status_tagihan; v_no TEXT; msg TEXT;
BEGIN
  BEGIN
    INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
    VALUES (11, 'dp', 27000000, CURRENT_DATE + 14) RETURNING tagihan_id, no_invoice, status INTO v_tagihan, v_no, v_status;
    msg := 'invoice ' || v_no || ' awal: ' || v_status;
    CALL sp_catat_pembayaran(v_tagihan, CURRENT_DATE, 10000000, 'transfer', 'TRF-DEMO-1');
    SELECT status INTO v_status FROM tagihan WHERE tagihan_id = v_tagihan;
    msg := msg || ' | bayar 10 jt: ' || v_status || ' (harapan sebagian)';
    CALL sp_catat_pembayaran(v_tagihan, CURRENT_DATE, 17000000, 'transfer', 'TRF-DEMO-2');
    SELECT status INTO v_status FROM tagihan WHERE tagihan_id = v_tagihan;
    msg := msg || ' | bayar 17 jt: ' || v_status || ' (harapan lunas)';
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-07 bayar bertahap -> status otomatis', msg);
END $$;

-- TD-08: status produksi sebelum DP lunas (AB-13) dan lompat status (E-05)
DO $$
DECLARE v_proj INT; msg1 TEXT; msg2 TEXT;
BEGIN
  BEGIN
    INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, tgl_selesai, nilai_project)
    VALUES ('Project uji status', 1, 1, 1, '2027-05-01', '2027-06-01', 100000000) RETURNING project_id INTO v_proj;
    UPDATE project SET status = 'konfirmasi'   WHERE project_id = v_proj;
    UPDATE project SET status = 'pra_produksi' WHERE project_id = v_proj;
    INSERT INTO tagihan (project_id, tahap, jumlah_tagihan, jatuh_tempo)
    VALUES (v_proj, 'dp', 30000000, CURRENT_DATE + 14);
    BEGIN
      UPDATE project SET status = 'produksi' WHERE project_id = v_proj;
      msg1 := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    EXCEPTION WHEN OTHERS THEN
      msg1 := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM;
    END;
    BEGIN
      UPDATE project SET status = 'selesai' WHERE project_id = v_proj;
      msg2 := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    EXCEPTION WHEN OTHERS THEN
      msg2 := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM;
    END;
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-08 produksi tanpa DP lunas (AB-13)', msg1);
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('E-05 lompat pra_produksi -> selesai', msg2);
END $$;

-- E-06: project 5 selesai padahal tagihan belum lunas (AB-14)
DO $$
DECLARE msg TEXT;
BEGIN
  BEGIN
    UPDATE project SET status = 'pasca_produksi' WHERE project_id = 5;
    BEGIN
      UPDATE project SET status = 'selesai' WHERE project_id = 5;
      msg := 'BERHASIL DISIMPAN (tidak seharusnya!)';
    EXCEPTION WHEN OTHERS THEN
      msg := 'DITOLAK [' || SQLSTATE || '] ' || SQLERRM;
    END;
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('E-06 selesai tapi tagihan belum lunas (AB-14)', msg);
END $$;

-- TD-09: hapus client yang punya project (FK RESTRICT, AB-16)
SELECT pg_temp.coba('TD-09 hapus client yang punya project', $q$ DELETE FROM client WHERE client_id = 1 $q$);

-- TD-10a: hapus project tanpa tagihan -> jadwal dan crew ikut terhapus (CASCADE)
DO $$
DECLARE v_proj INT; n_jadwal INT; n_crew INT; msg TEXT;
BEGIN
  BEGIN
    INSERT INTO project (judul_project, client_id, produser_id, jenis_id, tgl_mulai, nilai_project)
    VALUES ('Project uji hapus', 2, 2, 2, '2027-07-01', 40000000) RETURNING project_id INTO v_proj;
    INSERT INTO project_crew (project_id, crew_id, peran, honor) VALUES (v_proj, 1, 'Sutradara', 5000000);
    INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
    VALUES (v_proj, 2, '2027-07-05', '08:00', '12:00');
    DELETE FROM project WHERE project_id = v_proj;
    SELECT COUNT(*) INTO n_jadwal FROM jadwal_syuting WHERE project_id = v_proj;
    SELECT COUNT(*) INTO n_crew   FROM project_crew   WHERE project_id = v_proj;
    msg := 'sisa jadwal: ' || n_jadwal || ', sisa project_crew: ' || n_crew || ' (harapan 0 dan 0)';
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-10a hapus project -> CASCADE', msg);
END $$;
SELECT pg_temp.coba('TD-10b hapus project yang punya tagihan', $q$ DELETE FROM project WHERE project_id = 1 $q$);

-- TD-11: update nilai project tercatat di audit_log
DO $$
DECLARE msg TEXT; r RECORD;
BEGIN
  BEGIN
    PERFORM set_config('app.user_id', '1', true);
    UPDATE project SET nilai_project = 95000000 WHERE project_id = 11;
    SELECT * INTO r FROM audit_log
     WHERE nama_tabel = 'project' AND record_id = 11 AND aksi = 'UPDATE' ORDER BY log_id DESC LIMIT 1;
    msg := 'audit_log: aksi=' || r.aksi || ', nilai lama=' || (r.data_lama ->> 'nilai_project')
        || ', nilai baru=' || (r.data_baru ->> 'nilai_project') || ', user_id=' || r.user_id;
    RAISE EXCEPTION USING ERRCODE = 'XX999';
  EXCEPTION WHEN SQLSTATE 'XX999' THEN NULL;
  END;
  INSERT INTO pg_temp.hasil (kode, keterangan) VALUES ('TD-11 perubahan tercatat di audit_log', msg);
END $$;

-- TD-12: pembayaran gagal di tengah -> semua dibatalkan
-- Tagihan 20 (termin project 7, status sebagian, sisa 26 jt): langkah 1 valid (1 jt), langkah 2 melebihi sisa
DO $$
DECLARE sebelum NUMERIC; sesudah NUMERIC; msg TEXT;
BEGIN
  SELECT COALESCE(SUM(jumlah),0) INTO sebelum FROM pembayaran WHERE tagihan_id = 20;
  BEGIN
    CALL sp_catat_pembayaran(20, CURRENT_DATE, 1000000, 'transfer', 'TRF-OK');          -- langkah 1: valid
    CALL sp_catat_pembayaran(20, CURRENT_DATE, 999000000, 'transfer', 'TRF-GAGAL');     -- langkah 2: melebihi tagihan
    msg := 'BERHASIL DISIMPAN (tidak seharusnya!)';
  EXCEPTION WHEN OTHERS THEN
    msg := 'langkah 2 gagal: ' || SQLERRM;
  END;
  SELECT COALESCE(SUM(jumlah),0) INTO sesudah FROM pembayaran WHERE tagihan_id = 20;
  INSERT INTO pg_temp.hasil (kode, keterangan)
  VALUES ('TD-12 transaksi pembayaran dibatalkan', msg || ' | total dibayar sebelum: ' || sebelum || ', sesudah: ' || sesudah || ' (harapan sama: langkah 1 ikut dibatalkan)');
END $$;

-- Uji tambahan
SELECT pg_temp.coba('E-01 ubah honor yang sudah dibayar', $q$
  UPDATE project_crew SET honor = honor + 1000000 WHERE project_id = 1 AND status_bayar_honor = true
$q$);
SELECT pg_temp.coba('E-02 email client duplikat (UNIQUE)', $q$
  INSERT INTO client (nama_client, no_telp, email) VALUES ('Duplikat', '081200000000', 'andini@segaralami.co.id')
$q$);
SELECT pg_temp.coba('E-03 pembayaran melebihi tagihan', $q$
  INSERT INTO pembayaran (tagihan_id, tgl_bayar, jumlah, metode) VALUES (17, CURRENT_DATE, 500000000, 'transfer')
$q$);
SELECT pg_temp.coba('E-04 jam selesai <= jam mulai (CHECK)', $q$
  INSERT INTO jadwal_syuting (project_id, lokasi_id, tanggal, jam_mulai, jam_selesai)
  VALUES (8, 2, '2027-01-20', '15:00', '09:00')
$q$);
SELECT pg_temp.coba('E-07 honor dibayar tanpa tanggal (CHECK)', $q$
  UPDATE project_crew SET status_bayar_honor = true, tgl_bayar_honor = NULL
  WHERE project_id = 8 AND crew_id = (SELECT crew_id FROM project_crew WHERE project_id = 8 LIMIT 1)
$q$);

INSERT INTO pg_temp.hasil (kode, keterangan)
SELECT 'CEK-AKHIR', (SELECT count(*) FROM project) || ' project, ' || (SELECT count(*) FROM jadwal_syuting)
       || ' jadwal, ' || (SELECT count(*) FROM tagihan) || ' tagihan, ' || (SELECT count(*) FROM pembayaran) || ' pembayaran (harus sama dengan CEK-AWAL)';

SELECT kode, keterangan FROM pg_temp.hasil ORDER BY no;
