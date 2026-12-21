-- =====================================================================
-- reset.sql  |  ProdHouse DB  |  HAPUS semua objek ProdHouse (opsional)
-- Dipakai untuk mengulang dari nol di database yang sama.
-- PERHATIAN: semua data di tabel-tabel ini ikut hilang.
-- =====================================================================
DROP MATERIALIZED VIEW IF EXISTS mv_pendapatan_bulanan;
DROP VIEW IF EXISTS v_ringkasan_project, v_status_tagihan, v_jadwal_mendatang, v_honor_crew;

DROP TABLE IF EXISTS audit_log, app_user, pembayaran, tagihan, jadwal_peralatan, jadwal_crew,
                     jadwal_syuting, project_crew, project, maintenance_alat, peralatan,
                     kategori_alat, lokasi, crew, jabatan, jenis_project, produser, client CASCADE;

DROP PROCEDURE IF EXISTS sp_catat_pembayaran(INT, DATE, NUMERIC, metode_bayar, VARCHAR);
DROP PROCEDURE IF EXISTS sp_refresh_status_tagihan();
DROP FUNCTION IF EXISTS fn_status_tagihan(NUMERIC, NUMERIC, DATE);
DROP FUNCTION IF EXISTS fn_sisa_tagihan(INT);
DROP FUNCTION IF EXISTS fn_stok_tersedia(INT, TSRANGE);
DROP FUNCTION IF EXISTS fn_crew_tersedia(INT, TSRANGE);
DROP FUNCTION IF EXISTS trg_fn_updated_at(), trg_fn_kode_otomatis(), trg_fn_cek_bentrok_crew(),
                        trg_fn_cek_stok_alat(), trg_fn_cek_total_tagihan(), trg_fn_cek_bayar_lebih(),
                        trg_fn_hitung_status_tagihan(), trg_fn_sentuh_tagihan(),
                        trg_fn_cek_status_project(), trg_fn_kunci_honor(), trg_fn_audit();

DROP TYPE IF EXISTS status_project, status_jadwal, tahap_tagihan, status_tagihan,
                    metode_bayar, kondisi_alat, peran_user;
-- Role (app_admin dst.) sengaja tidak dihapus karena bersifat global di server.
