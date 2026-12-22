-- =====================================================================
-- hapus_semua_data.sql  |  SetLoka  |  kosongkan SEMUA tabel (struktur tetap)
-- PERHATIAN: permanen, termasuk akun login.
-- Setelah ini jalankan dml.sql untuk mengembalikan data dummy awal.
-- Beda dengan reset.sql, yang juga menghapus tabel, function, dan view.
-- =====================================================================
TRUNCATE client, produser, jenis_project, jabatan, kategori_alat, lokasi,
         crew, peralatan, maintenance_alat, project, project_crew,
         jadwal_syuting, jadwal_crew, jadwal_peralatan, tagihan,
         pembayaran, app_user, audit_log
RESTART IDENTITY;

REFRESH MATERIALIZED VIEW mv_pendapatan_bulanan;
