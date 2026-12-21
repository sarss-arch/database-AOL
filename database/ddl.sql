-- =====================================================================
-- ddl.sql  |  ProdHouse DB  |  Kelompok 1 (LB20)
-- PostgreSQL 16+ (target PostgreSQL 18). Jalankan PERTAMA, di database kosong.
-- Isi: ekstensi, ENUM, 18 tabel + constraint, index.
-- Konvensi: snake_case, PK IDENTITY, created_at/updated_at TIMESTAMPTZ.
-- =====================================================================

-- Ekstensi: btree_gist dibutuhkan EXCLUDE (kombinasi "=" dan "&&").
-- pgcrypto dipakai dml.sql untuk membuat hash bcrypt akun demo.
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tipe ENUM (PRD 12.2)
-- ---------------------------------------------------------------------
CREATE TYPE status_project AS ENUM
  ('draft','konfirmasi','pra_produksi','produksi','pasca_produksi','selesai','batal');
CREATE TYPE status_jadwal  AS ENUM ('terjadwal','selesai','ditunda','batal');
CREATE TYPE tahap_tagihan  AS ENUM ('dp','termin','pelunasan');
CREATE TYPE status_tagihan AS ENUM ('belum_bayar','sebagian','lunas','terlambat');
CREATE TYPE metode_bayar   AS ENUM ('transfer','tunai','qris','kartu');
CREATE TYPE kondisi_alat   AS ENUM ('baik','maintenance','rusak');
CREATE TYPE peran_user     AS ENUM ('admin','produser','finance');

-- ---------------------------------------------------------------------
-- 2. Tabel master
-- ---------------------------------------------------------------------
CREATE TABLE client (
  client_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_client  VARCHAR(100) NOT NULL,
  perusahaan   VARCHAR(100),                       -- NULL = client perorangan
  no_telp      VARCHAR(20)  NOT NULL,
  email        VARCHAR(100) UNIQUE,
  alamat       TEXT,
  is_active    BOOLEAN NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_client_telp  CHECK (no_telp ~ '^\+?[0-9]{8,15}$'),
  CONSTRAINT ck_client_email CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

CREATE TABLE produser (
  produser_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_produser VARCHAR(100) NOT NULL,
  no_telp       VARCHAR(20)  NOT NULL,
  email         VARCHAR(100) NOT NULL UNIQUE,
  is_active     BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_produser_telp  CHECK (no_telp ~ '^\+?[0-9]{8,15}$'),
  CONSTRAINT ck_produser_email CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

CREATE TABLE jenis_project (
  jenis_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_jenis  VARCHAR(50) NOT NULL UNIQUE,
  deskripsi   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE jabatan (
  jabatan_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_jabatan  VARCHAR(50) NOT NULL UNIQUE,
  deskripsi     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE kategori_alat (
  kategori_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_kategori  VARCHAR(50) NOT NULL UNIQUE,
  deskripsi      TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE lokasi (
  lokasi_id         INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_lokasi       VARCHAR(100) NOT NULL,
  alamat            TEXT NOT NULL,
  kota              VARCHAR(50) NOT NULL,
  biaya_sewa        NUMERIC(12,2) NOT NULL DEFAULT 0,   -- biaya per hari jadwal
  kontak_pengelola  VARCHAR(100),
  is_active         BOOLEAN NOT NULL DEFAULT true,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_lokasi_biaya CHECK (biaya_sewa >= 0)
);

CREATE TABLE crew (
  crew_id     INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_crew   VARCHAR(100) NOT NULL,
  no_telp     VARCHAR(20)  NOT NULL,
  email       VARCHAR(100) UNIQUE,
  jabatan_id  INT NOT NULL REFERENCES jabatan(jabatan_id) ON DELETE RESTRICT,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_crew_telp  CHECK (no_telp ~ '^\+?[0-9]{8,15}$'),
  CONSTRAINT ck_crew_email CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$')
);

CREATE TABLE peralatan (
  alat_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kode_alat    VARCHAR(20) NOT NULL UNIQUE,
  nama_alat    VARCHAR(100) NOT NULL,
  merk         VARCHAR(50),
  kategori_id  INT NOT NULL REFERENCES kategori_alat(kategori_id) ON DELETE RESTRICT,
  stok         INT NOT NULL DEFAULT 1,
  kondisi      kondisi_alat NOT NULL DEFAULT 'baik',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_peralatan_stok CHECK (stok >= 0)
);

CREATE TABLE maintenance_alat (
  maintenance_id  INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  alat_id         INT NOT NULL REFERENCES peralatan(alat_id) ON DELETE CASCADE,
  tgl_mulai       DATE NOT NULL,
  tgl_selesai     DATE,                              -- NULL = masih berjalan
  deskripsi       TEXT NOT NULL,
  biaya           NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_maint_tanggal CHECK (tgl_selesai IS NULL OR tgl_selesai >= tgl_mulai),
  CONSTRAINT ck_maint_biaya   CHECK (biaya >= 0),
  -- Satu alat tidak boleh punya dua periode maintenance yang tumpang tindih
  -- (di PostgreSQL 18 bisa diganti PRIMARY KEY/UNIQUE ... WITHOUT OVERLAPS).
  CONSTRAINT ex_maint_overlap EXCLUDE USING gist (
    alat_id WITH =,
    daterange(tgl_mulai, COALESCE(tgl_selesai, 'infinity'::date), '[]') WITH &&
  )
);

-- ---------------------------------------------------------------------
-- 3. Project dan turunannya
-- ---------------------------------------------------------------------
CREATE TABLE project (
  project_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kode_project  VARCHAR(20) NOT NULL UNIQUE,          -- diisi trg_kode_otomatis
  judul_project VARCHAR(150) NOT NULL,
  client_id     INT NOT NULL REFERENCES client(client_id)     ON DELETE RESTRICT,
  produser_id   INT NOT NULL REFERENCES produser(produser_id) ON DELETE RESTRICT,
  jenis_id      INT NOT NULL REFERENCES jenis_project(jenis_id) ON DELETE RESTRICT,
  tgl_mulai     DATE NOT NULL,
  tgl_selesai   DATE,
  nilai_project NUMERIC(14,2) NOT NULL,
  status        status_project NOT NULL DEFAULT 'draft',
  catatan       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_project_tanggal CHECK (tgl_selesai IS NULL OR tgl_selesai >= tgl_mulai),
  CONSTRAINT ck_project_nilai   CHECK (nilai_project > 0)
);

CREATE TABLE project_crew (
  project_id         INT NOT NULL REFERENCES project(project_id) ON DELETE CASCADE,
  crew_id            INT NOT NULL REFERENCES crew(crew_id)       ON DELETE RESTRICT,
  peran              VARCHAR(50) NOT NULL,
  honor              NUMERIC(12,2) NOT NULL DEFAULT 0,
  status_bayar_honor BOOLEAN NOT NULL DEFAULT false,
  tgl_bayar_honor    DATE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, crew_id),
  CONSTRAINT ck_pc_honor CHECK (honor >= 0),
  CONSTRAINT ck_pc_bayar CHECK (NOT status_bayar_honor OR tgl_bayar_honor IS NOT NULL)
);

CREATE TABLE jadwal_syuting (
  jadwal_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  project_id  INT NOT NULL REFERENCES project(project_id) ON DELETE CASCADE,
  lokasi_id   INT NOT NULL REFERENCES lokasi(lokasi_id)   ON DELETE RESTRICT,
  tanggal     DATE NOT NULL,
  jam_mulai   TIME NOT NULL,
  jam_selesai TIME NOT NULL,
  -- Generated column STORED agar bisa diindex dan dipakai EXCLUDE.
  -- GREATEST(...) menjaga agar jam_selesai < jam_mulai ditolak oleh CHECK di bawah
  -- (pesan error yang jelas), bukan oleh error tipe range.
  waktu       TSRANGE GENERATED ALWAYS AS
                (tsrange(tanggal + jam_mulai, GREATEST(tanggal + jam_mulai, tanggal + jam_selesai))) STORED,
  status      status_jadwal NOT NULL DEFAULT 'terjadwal',
  keterangan  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_jadwal_jam CHECK (jam_selesai > jam_mulai),
  -- AB-07: satu lokasi tidak boleh dipakai dua jadwal (non-batal) yang waktunya beririsan
  CONSTRAINT ex_jadwal_lokasi EXCLUDE USING gist (lokasi_id WITH =, waktu WITH &&)
    WHERE (status <> 'batal')
);

CREATE TABLE jadwal_crew (
  jadwal_id  INT NOT NULL REFERENCES jadwal_syuting(jadwal_id) ON DELETE CASCADE,
  crew_id    INT NOT NULL REFERENCES crew(crew_id) ON DELETE RESTRICT,
  call_time  TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (jadwal_id, crew_id)
);

CREATE TABLE jadwal_peralatan (
  jadwal_id   INT NOT NULL REFERENCES jadwal_syuting(jadwal_id) ON DELETE CASCADE,
  alat_id     INT NOT NULL REFERENCES peralatan(alat_id) ON DELETE RESTRICT,
  jumlah_unit INT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (jadwal_id, alat_id),
  CONSTRAINT ck_jp_unit CHECK (jumlah_unit > 0)
);

-- ---------------------------------------------------------------------
-- 4. Keuangan: project -> tagihan -> pembayaran
-- ---------------------------------------------------------------------
CREATE TABLE tagihan (
  tagihan_id      INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  no_invoice      VARCHAR(20) NOT NULL UNIQUE,         -- INV-TAHUN-NOMOR, trg_kode_otomatis
  project_id      INT NOT NULL REFERENCES project(project_id) ON DELETE RESTRICT,
  tahap           tahap_tagihan NOT NULL,
  jumlah_tagihan  NUMERIC(14,2) NOT NULL,
  tgl_terbit      DATE NOT NULL DEFAULT CURRENT_DATE,
  jatuh_tempo     DATE,
  status          status_tagihan NOT NULL DEFAULT 'belum_bayar',  -- dihitung trigger
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_tagihan_jumlah CHECK (jumlah_tagihan > 0),
  CONSTRAINT ck_tagihan_tempo  CHECK (jatuh_tempo IS NULL OR jatuh_tempo >= tgl_terbit)
);

CREATE TABLE pembayaran (
  pembayaran_id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tagihan_id    INT NOT NULL REFERENCES tagihan(tagihan_id) ON DELETE RESTRICT,
  tgl_bayar     DATE NOT NULL,
  jumlah        NUMERIC(14,2) NOT NULL,
  metode        metode_bayar NOT NULL,
  bukti_ref     VARCHAR(100),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_bayar_jumlah CHECK (jumlah > 0)
);

-- ---------------------------------------------------------------------
-- 5. Tabel sistem
-- ---------------------------------------------------------------------
CREATE TABLE app_user (
  user_id        INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email          VARCHAR(100) NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,                -- bcrypt
  peran          peran_user NOT NULL,
  produser_id    INT UNIQUE REFERENCES produser(produser_id) ON DELETE RESTRICT,  -- 1 : 0..1
  is_active      BOOLEAN NOT NULL DEFAULT true,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- produser_id hanya diisi untuk peran produser
  CONSTRAINT ck_user_produser CHECK ((peran = 'produser') = (produser_id IS NOT NULL))
);

CREATE TABLE audit_log (
  log_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nama_tabel  VARCHAR(50) NOT NULL,
  aksi        VARCHAR(10) NOT NULL,
  record_id   INT,
  data_lama   JSONB,
  data_baru   JSONB,
  user_id     INT REFERENCES app_user(user_id) ON DELETE SET NULL,
  waktu       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_audit_aksi CHECK (aksi IN ('INSERT','UPDATE','DELETE'))
);

-- ---------------------------------------------------------------------
-- 6. Index (FK, tanggal, status; GiST untuk waktu; partial untuk tagihan)
-- ---------------------------------------------------------------------
-- (PK gabungan sudah menjadi index untuk kolom pertamanya)
CREATE INDEX idx_project_client      ON project (client_id);
CREATE INDEX idx_project_produser    ON project (produser_id);
CREATE INDEX idx_project_jenis       ON project (jenis_id);
CREATE INDEX idx_project_status      ON project (status);
CREATE INDEX idx_project_tgl_mulai   ON project (tgl_mulai);
CREATE INDEX idx_crew_jabatan        ON crew (jabatan_id);
CREATE INDEX idx_project_crew_crew   ON project_crew (crew_id);
CREATE INDEX idx_jadwal_project      ON jadwal_syuting (project_id);
CREATE INDEX idx_jadwal_lokasi       ON jadwal_syuting (lokasi_id);
CREATE INDEX idx_jadwal_tanggal      ON jadwal_syuting (tanggal);
CREATE INDEX idx_jadwal_status       ON jadwal_syuting (status);
CREATE INDEX idx_jadwal_waktu        ON jadwal_syuting USING gist (waktu);
CREATE INDEX idx_jadwal_crew_crew    ON jadwal_crew (crew_id);
CREATE INDEX idx_jadwal_alat_alat    ON jadwal_peralatan (alat_id);
CREATE INDEX idx_peralatan_kategori  ON peralatan (kategori_id);
CREATE INDEX idx_peralatan_kondisi   ON peralatan (kondisi);
CREATE INDEX idx_maint_alat          ON maintenance_alat (alat_id);
CREATE INDEX idx_tagihan_project     ON tagihan (project_id);
CREATE INDEX idx_tagihan_status      ON tagihan (status);
CREATE INDEX idx_tagihan_tempo_open  ON tagihan (jatuh_tempo) WHERE status <> 'lunas';  -- partial
CREATE INDEX idx_bayar_tagihan       ON pembayaran (tagihan_id);
CREATE INDEX idx_bayar_tanggal       ON pembayaran (tgl_bayar);
CREATE INDEX idx_audit_tabel_record  ON audit_log (nama_tabel, record_id);
CREATE INDEX idx_audit_waktu         ON audit_log (waktu);
CREATE INDEX idx_audit_user          ON audit_log (user_id);
