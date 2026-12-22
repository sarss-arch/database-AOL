-- =====================================================================
-- hapus_client.sql  |  SetLoka  |  hapus SATU client beserta semua project-nya
-- PERHATIAN: permanen, tidak bisa dibatalkan setelah dijalankan.
-- Ganti angka v_client di bawah, lalu jalankan seluruh isi file.
-- ON DELETE RESTRICT (AB-16) tetap berlaku, jadi urutannya dari tabel anak ke induk.
-- Untuk aplikasi web, cukup nonaktifkan: UPDATE client SET is_active = false WHERE client_id = ...;
-- =====================================================================
DO $$
DECLARE
  v_client INT := 0;      -- <<< GANTI dengan client_id yang mau dihapus
BEGIN
  IF NOT EXISTS (SELECT 1 FROM client WHERE client_id = v_client) THEN
    RAISE EXCEPTION 'client_id % tidak ada. Ganti nilai v_client dulu.', v_client;
  END IF;

  DELETE FROM pembayaran WHERE tagihan_id IN (
    SELECT t.tagihan_id FROM tagihan t
    JOIN project p ON p.project_id = t.project_id
    WHERE p.client_id = v_client);
  DELETE FROM tagihan WHERE project_id IN (
    SELECT project_id FROM project WHERE client_id = v_client);
  -- jadwal_syuting, jadwal_crew, jadwal_peralatan, project_crew ikut terhapus (CASCADE)
  DELETE FROM project WHERE client_id = v_client;
  DELETE FROM client  WHERE client_id = v_client;
END $$;

REFRESH MATERIALIZED VIEW mv_pendapatan_bulanan;
