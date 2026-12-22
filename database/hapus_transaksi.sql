-- =====================================================================
-- hapus_transaksi.sql  |  SetLoka  |  kosongkan SEMUA transaksi
-- PERHATIAN: permanen. Semua project, jadwal, tagihan, pembayaran, dan audit_log hilang.
-- Data master tetap ada: client, produser, crew, lokasi, peralatan, akun login, dst.
-- =====================================================================
TRUNCATE pembayaran, tagihan, jadwal_peralatan, jadwal_crew,
         jadwal_syuting, project_crew, project, audit_log
RESTART IDENTITY;

REFRESH MATERIALIZED VIEW mv_pendapatan_bulanan;
