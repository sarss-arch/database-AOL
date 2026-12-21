-- =====================================================================
-- functions.sql  |  ProdHouse DB
-- Jalankan KEDUA (setelah ddl.sql). Isi: function, trigger, stored procedure.
-- Kode error: konflik jadwal/crew/stok memakai SQLSTATE 23P01 (sama dengan
-- EXCLUDE) agar backend cukup memetakan satu kode ke HTTP 409.
-- Aturan lain memakai SQLSTATE default P0001 dengan kode aturan [AB-xx] di pesan.
-- trg_fn_audit, trg_fn_cek_total_tagihan, trg_fn_cek_bayar_lebih berstatus SECURITY DEFINER
-- agar role non-admin (mis. app_finance) tetap bisa menulis audit_log dan mengunci baris yang dicek.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. FUNCTION UTILITAS
-- ---------------------------------------------------------------------

-- Status tagihan dari angka: dipakai trigger dan view agar rumusnya satu.
CREATE OR REPLACE FUNCTION fn_status_tagihan(
  p_jumlah NUMERIC, p_dibayar NUMERIC, p_jatuh_tempo DATE
) RETURNS status_tagihan
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN p_dibayar >= p_jumlah                              THEN 'lunas'::status_tagihan
    WHEN p_jatuh_tempo IS NOT NULL
         AND p_jatuh_tempo < CURRENT_DATE                   THEN 'terlambat'::status_tagihan
    WHEN p_dibayar > 0                                      THEN 'sebagian'::status_tagihan
    ELSE 'belum_bayar'::status_tagihan
  END;
$$;

-- Sisa tagihan sebuah project = total ditagih - total dibayar
CREATE OR REPLACE FUNCTION fn_sisa_tagihan(p_project_id INT)
RETURNS NUMERIC
LANGUAGE sql STABLE AS $$
  SELECT COALESCE((SELECT SUM(jumlah_tagihan) FROM tagihan WHERE project_id = p_project_id), 0)
       - COALESCE((SELECT SUM(p.jumlah) FROM pembayaran p
                   JOIN tagihan t USING (tagihan_id)
                   WHERE t.project_id = p_project_id), 0);
$$;

-- Stok alat yang masih tersedia pada rentang waktu tertentu
CREATE OR REPLACE FUNCTION fn_stok_tersedia(p_alat_id INT, p_waktu TSRANGE)
RETURNS INT
LANGUAGE sql STABLE AS $$
  SELECT a.stok - COALESCE((
           SELECT SUM(jp.jumlah_unit)::INT
           FROM jadwal_peralatan jp
           JOIN jadwal_syuting j USING (jadwal_id)
           WHERE jp.alat_id = a.alat_id
             AND j.status <> 'batal'
             AND j.waktu && p_waktu), 0)
  FROM peralatan a
  WHERE a.alat_id = p_alat_id;
$$;

-- Apakah crew bebas (tidak ada jadwal non-batal yang beririsan) pada rentang waktu itu
CREATE OR REPLACE FUNCTION fn_crew_tersedia(p_crew_id INT, p_waktu TSRANGE)
RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM jadwal_crew jc
    JOIN jadwal_syuting j USING (jadwal_id)
    WHERE jc.crew_id = p_crew_id
      AND j.status <> 'batal'
      AND j.waktu && p_waktu);
$$;

-- ---------------------------------------------------------------------
-- B. TRIGGER FUNCTION
-- ---------------------------------------------------------------------

-- trg_updated_at: isi updated_at otomatis
CREATE OR REPLACE FUNCTION trg_fn_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

-- trg_kode_otomatis: kode project PRJ-TAHUN-NNN dan nomor invoice INV-TAHUN-NNNN
-- Advisory lock mencegah dua transaksi mengambil nomor yang sama.
CREATE OR REPLACE FUNCTION trg_fn_kode_otomatis() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_tahun TEXT;
  v_next  INT;
BEGIN
  IF TG_TABLE_NAME = 'project' THEN
    IF NEW.kode_project IS NULL OR NEW.kode_project = '' THEN
      v_tahun := to_char(NEW.tgl_mulai, 'YYYY');
      PERFORM pg_advisory_xact_lock(hashtext('kode_project_' || v_tahun));
      SELECT COALESCE(MAX(substring(kode_project FROM '[0-9]+$')::INT), 0) + 1
        INTO v_next FROM project WHERE kode_project LIKE 'PRJ-' || v_tahun || '-%';
      NEW.kode_project := 'PRJ-' || v_tahun || '-' || lpad(v_next::TEXT, 3, '0');
    END IF;
  ELSIF TG_TABLE_NAME = 'tagihan' THEN
    IF NEW.no_invoice IS NULL OR NEW.no_invoice = '' THEN
      v_tahun := to_char(COALESCE(NEW.tgl_terbit, CURRENT_DATE), 'YYYY');
      PERFORM pg_advisory_xact_lock(hashtext('no_invoice_' || v_tahun));
      SELECT COALESCE(MAX(substring(no_invoice FROM '[0-9]+$')::INT), 0) + 1
        INTO v_next FROM tagihan WHERE no_invoice LIKE 'INV-' || v_tahun || '-%';
      NEW.no_invoice := 'INV-' || v_tahun || '-' || lpad(v_next::TEXT, 4, '0');
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- trg_cek_bentrok_crew (AB-08): crew tidak boleh di dua jadwal yang waktunya beririsan
CREATE OR REPLACE FUNCTION trg_fn_cek_bentrok_crew() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_waktu TSRANGE;
  v_bentrok RECORD;
BEGIN
  SELECT waktu INTO v_waktu FROM jadwal_syuting WHERE jadwal_id = NEW.jadwal_id;

  SELECT j.jadwal_id, j.tanggal, j.jam_mulai, j.jam_selesai, c.nama_crew
    INTO v_bentrok
  FROM jadwal_crew jc
  JOIN jadwal_syuting j USING (jadwal_id)
  JOIN crew c ON c.crew_id = jc.crew_id
  WHERE jc.crew_id = NEW.crew_id
    AND jc.jadwal_id <> NEW.jadwal_id
    AND j.status <> 'batal'
    AND j.waktu && v_waktu
  LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION '[AB-08] Crew % sudah bertugas di jadwal #% (% %-%) yang waktunya beririsan',
      v_bentrok.nama_crew, v_bentrok.jadwal_id, v_bentrok.tanggal,
      v_bentrok.jam_mulai, v_bentrok.jam_selesai
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

-- trg_cek_stok_alat (AB-09, AB-10): alat harus berkondisi baik dan unit tidak melebihi stok
CREATE OR REPLACE FUNCTION trg_fn_cek_stok_alat() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_alat    peralatan%ROWTYPE;
  v_waktu   TSRANGE;
  v_terpakai INT;
BEGIN
  SELECT * INTO v_alat FROM peralatan WHERE alat_id = NEW.alat_id FOR SHARE;

  -- AB-10: hanya dicek saat alat baru dialokasikan, supaya alokasi lama tetap bisa diubah
  IF TG_OP = 'INSERT' OR NEW.alat_id <> OLD.alat_id THEN
    IF v_alat.kondisi <> 'baik' THEN
      RAISE EXCEPTION '[AB-10] Alat % (%) berkondisi %, tidak bisa dialokasikan',
        v_alat.nama_alat, v_alat.kode_alat, v_alat.kondisi;
    END IF;
  END IF;

  SELECT waktu INTO v_waktu FROM jadwal_syuting WHERE jadwal_id = NEW.jadwal_id;

  SELECT COALESCE(SUM(jp.jumlah_unit), 0) INTO v_terpakai
  FROM jadwal_peralatan jp
  JOIN jadwal_syuting j USING (jadwal_id)
  WHERE jp.alat_id = NEW.alat_id
    AND j.status <> 'batal'
    AND j.waktu && v_waktu
    AND NOT (jp.jadwal_id = NEW.jadwal_id AND jp.alat_id = NEW.alat_id);  -- abaikan baris sendiri

  IF v_terpakai + NEW.jumlah_unit > v_alat.stok THEN
    RAISE EXCEPTION '[AB-09] Stok % tidak cukup: stok %, sudah terpakai % di waktu itu, diminta %',
      v_alat.nama_alat, v_alat.stok, v_terpakai, NEW.jumlah_unit
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

-- trg_cek_total_tagihan (AB-12): total tagihan satu project <= nilai project
CREATE OR REPLACE FUNCTION trg_fn_cek_total_tagihan() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_nilai  NUMERIC;
  v_lain   NUMERIC;
BEGIN
  -- kunci baris project supaya dua tagihan yang dibuat bersamaan tidak lolos dua-duanya
  SELECT nilai_project INTO v_nilai FROM project WHERE project_id = NEW.project_id FOR UPDATE;

  SELECT COALESCE(SUM(jumlah_tagihan), 0) INTO v_lain
  FROM tagihan
  WHERE project_id = NEW.project_id
    AND (TG_OP = 'INSERT' OR tagihan_id <> NEW.tagihan_id);

  IF v_lain + NEW.jumlah_tagihan > v_nilai THEN
    RAISE EXCEPTION '[AB-12] Total tagihan (%) melebihi nilai project (%)',
      v_lain + NEW.jumlah_tagihan, v_nilai;
  END IF;
  RETURN NEW;
END $$;

-- Pembayaran tidak boleh melebihi jumlah tagihan (aturan M8)
CREATE OR REPLACE FUNCTION trg_fn_cek_bayar_lebih() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_jumlah NUMERIC;
  v_lain   NUMERIC;
BEGIN
  SELECT jumlah_tagihan INTO v_jumlah FROM tagihan WHERE tagihan_id = NEW.tagihan_id FOR UPDATE;

  SELECT COALESCE(SUM(jumlah), 0) INTO v_lain
  FROM pembayaran
  WHERE tagihan_id = NEW.tagihan_id
    AND (TG_OP = 'INSERT' OR pembayaran_id <> NEW.pembayaran_id);

  IF v_lain + NEW.jumlah > v_jumlah THEN
    RAISE EXCEPTION '[AB-12] Total pembayaran (%) melebihi jumlah tagihan (%)',
      v_lain + NEW.jumlah, v_jumlah;
  END IF;
  RETURN NEW;
END $$;

-- trg_update_status_tagihan: status dihitung ulang setiap tagihan/pembayaran berubah
-- (1) BEFORE di tagihan: hitung status dari total pembayaran
CREATE OR REPLACE FUNCTION trg_fn_hitung_status_tagihan() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_dibayar NUMERIC;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_dibayar := 0;
  ELSE
    SELECT COALESCE(SUM(jumlah), 0) INTO v_dibayar FROM pembayaran WHERE tagihan_id = NEW.tagihan_id;
  END IF;
  NEW.status := fn_status_tagihan(NEW.jumlah_tagihan, v_dibayar, NEW.jatuh_tempo);
  RETURN NEW;
END $$;

-- (2) AFTER di pembayaran: "sentuh" tagihan supaya trigger (1) menghitung ulang
CREATE OR REPLACE FUNCTION trg_fn_sentuh_tagihan() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    UPDATE tagihan SET updated_at = now() WHERE tagihan_id = OLD.tagihan_id;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    UPDATE tagihan SET updated_at = now() WHERE tagihan_id = NEW.tagihan_id;
  END IF;
  RETURN NULL;
END $$;

-- trg_cek_status_project (AB-13, AB-14) + alur status (PRD 7.2)
CREATE OR REPLACE FUNCTION trg_fn_cek_status_project() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_boleh BOOLEAN;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'draft' THEN
      RAISE EXCEPTION 'Project baru harus berstatus draft (diminta: %)', NEW.status;
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  v_boleh := CASE OLD.status
    WHEN 'draft'          THEN NEW.status IN ('konfirmasi','batal')
    WHEN 'konfirmasi'     THEN NEW.status IN ('pra_produksi','batal')
    WHEN 'pra_produksi'   THEN NEW.status IN ('produksi','batal')
    WHEN 'produksi'       THEN NEW.status = 'pasca_produksi'
    WHEN 'pasca_produksi' THEN NEW.status = 'selesai'
    ELSE false                                   -- selesai dan batal tidak bisa pindah lagi
  END;
  IF NOT v_boleh THEN
    RAISE EXCEPTION 'Alur status tidak valid: % -> %', OLD.status, NEW.status;
  END IF;

  -- AB-13: masuk produksi hanya jika DP sudah lunas
  IF NEW.status = 'produksi' AND NOT EXISTS (
       SELECT 1 FROM tagihan
       WHERE project_id = NEW.project_id AND tahap = 'dp' AND status = 'lunas') THEN
    RAISE EXCEPTION '[AB-13] Project belum boleh masuk produksi: DP belum lunas';
  END IF;

  -- AB-14: selesai hanya jika ada tagihan dan semuanya lunas
  IF NEW.status = 'selesai' AND (
       NOT EXISTS (SELECT 1 FROM tagihan WHERE project_id = NEW.project_id)
       OR EXISTS (SELECT 1 FROM tagihan WHERE project_id = NEW.project_id AND status <> 'lunas')) THEN
    RAISE EXCEPTION '[AB-14] Project belum boleh selesai: masih ada tagihan yang belum lunas';
  END IF;

  RETURN NEW;
END $$;

-- Honor yang sudah ditandai dibayar tidak boleh diubah nominalnya (M9)
CREATE OR REPLACE FUNCTION trg_fn_kunci_honor() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status_bayar_honor AND NEW.honor <> OLD.honor THEN
    RAISE EXCEPTION '[M9] Honor yang sudah dibayar tidak bisa diubah (crew %, project %)',
      OLD.crew_id, OLD.project_id;
  END IF;
  RETURN NEW;
END $$;

-- trg_audit: catat INSERT/UPDATE/DELETE ke audit_log. Argumen trigger = nama kolom id.
-- User diambil dari setting sesi: SELECT set_config('app.user_id', '3', false);
CREATE OR REPLACE FUNCTION trg_fn_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_row  JSONB;
  v_user INT;
BEGIN
  v_row  := to_jsonb(CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END);
  v_user := NULLIF(current_setting('app.user_id', true), '')::INT;

  INSERT INTO audit_log (nama_tabel, aksi, record_id, data_lama, data_baru, user_id)
  VALUES (
    TG_TABLE_NAME, TG_OP,
    (v_row ->> TG_ARGV[0])::INT,
    CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END,
    v_user);
  RETURN NULL;
END $$;

-- ---------------------------------------------------------------------
-- C. PASANG TRIGGER
-- ---------------------------------------------------------------------

-- updated_at di semua tabel yang punya kolomnya
DO $$
DECLARE t TEXT;
BEGIN
  FOR t IN SELECT table_name FROM information_schema.columns
           WHERE table_schema = 'public' AND column_name = 'updated_at'
  LOOP
    EXECUTE format('CREATE TRIGGER trg_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION trg_fn_updated_at()', t);
  END LOOP;
END $$;

CREATE TRIGGER trg_kode_project BEFORE INSERT ON project
  FOR EACH ROW EXECUTE FUNCTION trg_fn_kode_otomatis();
CREATE TRIGGER trg_kode_invoice BEFORE INSERT ON tagihan
  FOR EACH ROW EXECUTE FUNCTION trg_fn_kode_otomatis();

CREATE TRIGGER trg_cek_status_project BEFORE INSERT OR UPDATE OF status ON project
  FOR EACH ROW EXECUTE FUNCTION trg_fn_cek_status_project();

CREATE TRIGGER trg_cek_bentrok_crew BEFORE INSERT OR UPDATE ON jadwal_crew
  FOR EACH ROW EXECUTE FUNCTION trg_fn_cek_bentrok_crew();

CREATE TRIGGER trg_cek_stok_alat BEFORE INSERT OR UPDATE ON jadwal_peralatan
  FOR EACH ROW EXECUTE FUNCTION trg_fn_cek_stok_alat();

CREATE TRIGGER trg_cek_total_tagihan BEFORE INSERT OR UPDATE OF jumlah_tagihan, project_id ON tagihan
  FOR EACH ROW EXECUTE FUNCTION trg_fn_cek_total_tagihan();

CREATE TRIGGER trg_hitung_status_tagihan BEFORE INSERT OR UPDATE ON tagihan
  FOR EACH ROW EXECUTE FUNCTION trg_fn_hitung_status_tagihan();

CREATE TRIGGER trg_cek_bayar_lebih BEFORE INSERT OR UPDATE OF jumlah, tagihan_id ON pembayaran
  FOR EACH ROW EXECUTE FUNCTION trg_fn_cek_bayar_lebih();

CREATE TRIGGER trg_update_status_tagihan AFTER INSERT OR UPDATE OR DELETE ON pembayaran
  FOR EACH ROW EXECUTE FUNCTION trg_fn_sentuh_tagihan();

CREATE TRIGGER trg_kunci_honor BEFORE UPDATE ON project_crew
  FOR EACH ROW EXECUTE FUNCTION trg_fn_kunci_honor();

-- Audit: project, pembayaran, tagihan, project_crew (M12)
CREATE TRIGGER trg_audit_project AFTER INSERT OR UPDATE OR DELETE ON project
  FOR EACH ROW EXECUTE FUNCTION trg_fn_audit('project_id');
CREATE TRIGGER trg_audit_pembayaran AFTER INSERT OR UPDATE OR DELETE ON pembayaran
  FOR EACH ROW EXECUTE FUNCTION trg_fn_audit('pembayaran_id');
CREATE TRIGGER trg_audit_tagihan AFTER INSERT OR UPDATE OR DELETE ON tagihan
  FOR EACH ROW EXECUTE FUNCTION trg_fn_audit('tagihan_id');
-- project_crew punya PK gabungan; record_id diisi project_id, detail lengkap ada di JSONB
CREATE TRIGGER trg_audit_project_crew AFTER INSERT OR UPDATE OR DELETE ON project_crew
  FOR EACH ROW EXECUTE FUNCTION trg_fn_audit('project_id');

-- ---------------------------------------------------------------------
-- D. STORED PROCEDURE
-- ---------------------------------------------------------------------

-- sp_catat_pembayaran: catat pembayaran + perbarui status dalam SATU transaksi.
-- Jika ada langkah yang gagal, seluruh perubahan ikut dibatalkan.
CREATE OR REPLACE PROCEDURE sp_catat_pembayaran(
  p_tagihan_id INT,
  p_tgl_bayar  DATE,
  p_jumlah     NUMERIC,
  p_metode     metode_bayar,
  p_bukti_ref  VARCHAR DEFAULT NULL
)
LANGUAGE plpgsql AS $$
DECLARE
  v_status status_tagihan;
  v_sisa   NUMERIC;
BEGIN
  PERFORM 1 FROM tagihan WHERE tagihan_id = p_tagihan_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Tagihan #% tidak ditemukan', p_tagihan_id;
  END IF;

  INSERT INTO pembayaran (tagihan_id, tgl_bayar, jumlah, metode, bukti_ref)
  VALUES (p_tagihan_id, p_tgl_bayar, p_jumlah, p_metode, p_bukti_ref);

  SELECT t.status, t.jumlah_tagihan - COALESCE(SUM(p.jumlah), 0)
    INTO v_status, v_sisa
  FROM tagihan t LEFT JOIN pembayaran p USING (tagihan_id)
  WHERE t.tagihan_id = p_tagihan_id
  GROUP BY t.tagihan_id, t.status, t.jumlah_tagihan;

  RAISE NOTICE 'Pembayaran tercatat. Status tagihan #%: %, sisa: %', p_tagihan_id, v_status, v_sisa;
END $$;

-- sp_refresh_status_tagihan: hitung ulang status semua tagihan yang belum lunas.
-- Dijalankan berkala (mis. harian) agar tagihan yang lewat jatuh tempo menjadi "terlambat".
CREATE OR REPLACE PROCEDURE sp_refresh_status_tagihan()
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE tagihan SET updated_at = now() WHERE status <> 'lunas';
END $$;
