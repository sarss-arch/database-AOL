-- =====================================================================
-- setup.sql  |  jalankan semua skrip berurutan dengan psql, dari folder database/:
--     psql -d prodhouse -v ON_ERROR_STOP=1 -f setup.sql
-- (\i hanya dikenali psql. Di pgAdmin/DBeaver jalankan file satu per satu sesuai urutan.)
-- =====================================================================
\i ddl.sql
\i functions.sql
\i views.sql
\i dml.sql
\i roles.sql
-- Opsional setelah itu:
--   \i queries.sql       12 query demo
--   \i demo_salah.sql    skrip input salah (di-ROLLBACK, data aman)
