-- =====================================================================
-- roles.sql  |  ProdHouse DB  |  role database dan GRANT (PRD bagian 13)
-- Jalankan sebagai superuser/pemilik database, SETELAH ddl, functions, views, dml.
-- Role di bawah adalah "group role" tanpa login. Aplikasi (backend) membuat satu
-- login role lalu memberinya salah satu role ini, lihat contoh di akhir file.
-- Matriks hak akses mengikuti PRD bagian 4 (Admin / Produser / Finance).
-- =====================================================================

DO $$
DECLARE r TEXT;
BEGIN
  FOREACH r IN ARRAY ARRAY['app_admin','app_produser','app_finance','app_readonly'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', r);
    END IF;
  END LOOP;
END $$;

-- Bersihkan hak lama supaya skrip ini bisa dijalankan ulang
REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM app_admin, app_produser, app_finance, app_readonly;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM app_admin, app_produser, app_finance, app_readonly;

GRANT USAGE ON SCHEMA public TO app_admin, app_produser, app_finance, app_readonly;

-- ---------------- app_admin: semua akses ----------------
GRANT ALL ON ALL TABLES IN SCHEMA public TO app_admin;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO app_admin;
GRANT EXECUTE ON ALL PROCEDURES IN SCHEMA public TO app_admin;

-- ---------------- app_produser: operasional project ----------------
-- Baca semua data master dan keuangan; tulis project, crew project, jadwal, alat per jadwal.
GRANT SELECT ON client, produser, jenis_project, jabatan, crew, lokasi, kategori_alat,
                peralatan, maintenance_alat, project, project_crew, jadwal_syuting,
                jadwal_crew, jadwal_peralatan, tagihan, pembayaran
      TO app_produser;
GRANT INSERT, UPDATE         ON project TO app_produser;          -- tanpa DELETE (soft delete / status batal)
GRANT INSERT, UPDATE, DELETE ON project_crew, jadwal_syuting, jadwal_crew, jadwal_peralatan TO app_produser;
GRANT SELECT ON v_ringkasan_project, v_status_tagihan, v_jadwal_mendatang, v_honor_crew,
                mv_pendapatan_bulanan TO app_produser;
GRANT EXECUTE ON FUNCTION fn_stok_tersedia(INT, TSRANGE), fn_crew_tersedia(INT, TSRANGE),
                          fn_sisa_tagihan(INT) TO app_produser;

-- ---------------- app_finance: tagihan, pembayaran, honor ----------------
GRANT SELECT ON client, produser, jenis_project, jabatan, crew, lokasi, kategori_alat,
                peralatan, project, project_crew, jadwal_syuting, tagihan, pembayaran
      TO app_finance;
GRANT INSERT, UPDATE, DELETE ON tagihan, pembayaran TO app_finance;
GRANT UPDATE (status_bayar_honor, tgl_bayar_honor) ON project_crew TO app_finance;   -- hanya menandai honor
GRANT UPDATE (status) ON project TO app_finance;                                       -- ubah status (mis. konfirmasi)
GRANT SELECT ON v_ringkasan_project, v_status_tagihan, v_honor_crew, mv_pendapatan_bulanan TO app_finance;
GRANT EXECUTE ON FUNCTION fn_sisa_tagihan(INT), fn_status_tagihan(NUMERIC, NUMERIC, DATE) TO app_finance;
GRANT EXECUTE ON PROCEDURE sp_catat_pembayaran(INT, DATE, NUMERIC, metode_bayar, VARCHAR),
                           sp_refresh_status_tagihan() TO app_finance;

-- ---------------- app_readonly: hanya baca (tanpa app_user dan audit_log) ----------------
GRANT SELECT ON client, produser, jenis_project, jabatan, crew, lokasi, kategori_alat,
                peralatan, maintenance_alat, project, project_crew, jadwal_syuting,
                jadwal_crew, jadwal_peralatan, tagihan, pembayaran,
                v_ringkasan_project, v_status_tagihan, v_jadwal_mendatang, v_honor_crew,
                mv_pendapatan_bulanan
      TO app_readonly;

-- app_user (hash password) dan audit_log hanya untuk app_admin (sudah tercakup GRANT ALL di atas).

-- ---------------------------------------------------------------------
-- Contoh login role untuk backend (ganti password, jangan di-commit ke GitHub):
--   CREATE ROLE prodhouse_api LOGIN PASSWORD 'GANTI_DENGAN_PASSWORD_KUAT' IN ROLE app_admin;
-- Backend lalu men-set user aplikasi per request agar tercatat di audit_log:
--   SELECT set_config('app.user_id', '3', true);   -- true = hanya berlaku di transaksi ini
-- ---------------------------------------------------------------------
