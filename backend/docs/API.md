# Dokumentasi API ProdHouse DB

Base URL: `http://localhost:3000/api/v1`
Semua endpoint kecuali `/health` dan `/auth/login` butuh header `Authorization: Bearer <token>`.

## Format response

Sukses:
```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 10, "total": 25, "total_pages": 3 } }
```
`meta` hanya ada di endpoint daftar (list).

Gagal:
```json
{ "success": false, "error": { "code": "SCHEDULE_CONFLICT", "message": "[AB-07] Lokasi sudah dipakai di jam tersebut", "details": { "rule": "AB-07" } } }
```

| HTTP | `error.code` | Arti |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Input tidak valid. `details` = daftar `{ field, message }` |
| 400 | `CHECK_VIOLATION`, `REQUIRED`, `INVALID_INPUT`, `INVALID_REFERENCE` | Ditolak constraint database |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` | Belum login, token salah/kedaluwarsa, password salah |
| 403 | `FORBIDDEN` | Peran tidak punya akses / bukan project milik produser |
| 404 | `NOT_FOUND` | Data atau endpoint tidak ada |
| 409 | `SCHEDULE_CONFLICT` | Bentrok lokasi (AB-07), crew (AB-08), stok alat (AB-09) |
| 409 | `BUSINESS_RULE` | Aturan lain dari trigger: AB-10, AB-12, AB-13, AB-14, M9, alur status |
| 409 | `DUPLICATE` | Data unik sudah ada (email, kode alat, crew dobel di project). `details.field` |
| 409 | `IN_USE` | Data masih dipakai, tidak bisa dihapus |
| 429 | `TOO_MANY_REQUESTS` | Terlalu banyak percobaan login |
| 500 | `INTERNAL_ERROR` | Kesalahan server (lihat log terminal backend) |

## Query untuk endpoint daftar

| Param | Contoh | Keterangan |
|---|---|---|
| `page` | `2` | Mulai dari 1 |
| `limit` | `25` | 10, 25, 50, atau 100 |
| `search` | `senja` | Cari teks (tidak peka huruf besar/kecil) |
| `sort` | `tgl_mulai` | Kolom yang diizinkan per endpoint |
| `order` | `desc` | `asc` / `desc` |
| filter | `status=produksi` | Lihat kolom "Filter" di tabel bawah |

Tanggal selalu `YYYY-MM-DD`, jam `HH:MM`. Angka uang dikirim dan diterima sebagai number.

Peran: **A** = admin, **P** = produser, **F** = finance. "P (milik)" = produser hanya untuk project yang ia pegang.

---

## Autentikasi dan akun

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/health` | publik | Cek server + versi database |
| POST | `/auth/login` | publik | Body `{ email, password }` → `{ token, user }` |
| GET | `/auth/me` | semua | Data user login |
| GET | `/users` | A | Filter: `peran`, `is_active` |
| POST | `/users` | A | `{ email, password (min 8), peran, produser_id? }` (produser_id wajib untuk peran produser) |
| GET/PUT | `/users/:id` | A | PUT boleh kirim `password` baru, `is_active` |
| DELETE | `/users/:id` | A | Menonaktifkan akun |

## Data master

Pola sama untuk semua: `GET /x` (daftar), `GET /x/:id`, `POST /x`, `PUT /x/:id` (parsial), `DELETE /x/:id`.
DELETE pada tabel yang punya `is_active` = **nonaktifkan** (`deleted: "soft"`); tabel lain dihapus permanen
dan ditolak `409 IN_USE` jika masih dipakai.

| Endpoint | Baca | Tulis | Hapus | Body POST | Filter / sort |
|---|---|---|---|---|---|
| `/clients` | A P F | A P | A | `nama_client`, `no_telp`, `perusahaan?`, `email?`, `alamat?` | `is_active` · sort `nama_client`, `perusahaan`, `created_at` |
| `/producers` | A P F | A | A | `nama_produser`, `no_telp`, `email` | `is_active` |
| `/crews` | A P F | A P | A | `nama_crew`, `no_telp`, `jabatan_id`, `email?` | `is_active`, `jabatan_id` · sort `nama_crew`, `nama_jabatan` |
| `/positions` (jabatan) | A P F | A | A | `nama_jabatan`, `deskripsi?` | |
| `/project-types` | A P F | A | A | `nama_jenis`, `deskripsi?` | |
| `/equipment-categories` | A P F | A | A | `nama_kategori`, `deskripsi?` | |
| `/locations` | A P F | A P | A | `nama_lokasi`, `alamat`, `kota`, `biaya_sewa?`, `kontak_pengelola?` | `is_active`, `kota` |
| `/equipment` (peralatan) | A P F | A P | A | `kode_alat`, `nama_alat`, `kategori_id`, `stok`, `merk?`, `kondisi?` | `kategori_id`, `kondisi` |

Endpoint tambahan:

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/clients/:id/projects` | A P F | Profil client: riwayat project, total nilai (F-11) |
| GET | `/crews/:id/projects` | A P F | Profil crew: riwayat project, total honor, belum dibayar (F-12) |
| GET | `/crews/:id/availability?tanggal=&jam_mulai=&jam_selesai=` | A P | `tersedia` + daftar jadwal yang bentrok (F-18). Jam opsional (tanpa jam = seharian) |
| GET | `/equipment/inventory?tanggal=&kategori_id=` | A P F | Semua alat: `stok`, `stok_terpakai`, `stok_tersedia` pada tanggal itu (F-26) |
| GET | `/equipment/:id/availability?tanggal=&jam_mulai=&jam_selesai=` | A P | Stok tersedia + alokasi di waktu itu |
| GET | `/equipment/:id/maintenance` | A P F | Riwayat maintenance |
| POST | `/equipment/:id/maintenance` | A P | `{ tgl_mulai, deskripsi, tgl_selesai?, biaya? }`. Tanpa `tgl_selesai` → kondisi alat jadi `maintenance` |
| PUT | `/equipment/:id/maintenance/:maintenanceId` | A P | Mis. `{ tgl_selesai }` → kondisi kembali `baik` jika tidak ada maintenance lain berjalan |

## Project (M4, M5, M9)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/projects` | A P F | Filter: `status`, `client_id`, `produser_id`, `jenis_id`, `from`, `to` (tgl_mulai), `mine=true` (produser). Sort: `kode_project`, `judul_project`, `tgl_mulai`, `nilai_project`, `status`, `nama_client` |
| POST | `/projects` | A P | `{ judul_project, client_id, jenis_id, tgl_mulai, tgl_selesai?, nilai_project, catatan?, produser_id }` (produser: `produser_id` otomatis). Hasil: `kode_project` otomatis, status `draft` |
| GET | `/projects/:id` | A P F | Detail lengkap: info, `status_berikutnya`, `crew`, `jadwal` (+ `crew` & `peralatan` per jadwal), `tagihan`, `ringkasan` |
| PUT | `/projects/:id` | A, P (milik) | Ubah field selain status |
| PATCH | `/projects/:id/status` | A, P (milik), F | `{ status }`. Alur: draft → konfirmasi → pra_produksi → produksi → pasca_produksi → selesai; batal dari 3 status awal. Produksi butuh DP lunas, selesai butuh semua tagihan lunas |
| GET | `/projects/:id/summary` | A P F | Biaya dan margin (v_ringkasan_project) |
| DELETE | `/projects/:id` | A | Hapus permanen (ditolak jika sudah ada tagihan). Untuk membatalkan, pakai status `batal` |
| GET | `/projects/:id/crews` | A P F | Crew project |
| POST | `/projects/:id/crews` | A, P (milik) | `{ crew_id, peran, honor }` |
| PUT | `/projects/:id/crews/:crewId` | A, P (milik) | `{ peran?, honor? }`. Honor yang sudah dibayar dikunci |
| DELETE | `/projects/:id/crews/:crewId` | A, P (milik) | Juga melepas crew dari jadwal project ini |
| PATCH | `/projects/:id/crews/:crewId/pay` | A F | `{ status_bayar_honor: true, tgl_bayar_honor? }` (default hari ini) |

## Jadwal syuting (M6, M7)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/schedules` | A P F | Untuk kalender: `?from=2027-03-01&to=2027-03-31&limit=100`. Filter juga `project_id`, `lokasi_id`, `produser_id`, `status` |
| POST | `/schedules` | A, P (milik) | `{ project_id, lokasi_id, tanggal, jam_mulai, jam_selesai, keterangan? }`. Tanggal harus di dalam rentang project. Lokasi bentrok → 409 |
| GET | `/schedules/:id` | A P F | Detail + `crew` + `peralatan` |
| PUT | `/schedules/:id` | A, P (milik) | Ubah tanggal/jam/lokasi; crew & alat yang sudah dialokasikan dicek ulang |
| PATCH | `/schedules/:id/status` | A, P (milik) | `{ status: terjadwal / selesai / ditunda / batal }` |
| DELETE | `/schedules/:id` | A, P (milik) | Alokasi crew & alat ikut terhapus |
| GET | `/schedules/:id/equipment` | A P F | Alat di jadwal |
| POST | `/schedules/:id/equipment` | A, P (milik) | `{ alat_id, jumlah_unit }`. Jika alat sudah ada, jumlah diganti. Stok kurang / alat tidak baik → 409 |
| DELETE | `/schedules/:id/equipment/:alatId` | A, P (milik) | |
| GET | `/schedules/:id/crews` | A P F | Crew di jadwal |
| POST | `/schedules/:id/crews` | A, P (milik) | `{ crew_id, call_time? }`. Crew harus sudah ada di project. Bentrok → 409 |
| DELETE | `/schedules/:id/crews/:crewId` | A, P (milik) | |

## Keuangan (M8, M9)

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/invoices` | A P F | Filter: `project_id`, `status` (belum_bayar/sebagian/lunas/terlambat, dihitung hari ini), `tahap`, `from`, `to`, `belum_lunas=true`. Sort: `jatuh_tempo`, `tgl_terbit`, `no_invoice`, `sisa`, `hari_terlambat` |
| POST | `/invoices` | A F | `{ project_id, tahap: dp/termin/pelunasan, jumlah_tagihan, jatuh_tempo?, tgl_terbit? }`. `no_invoice` otomatis. Total > nilai project → 409 |
| GET | `/invoices/:id` | A P F | Detail + daftar `pembayaran` |
| GET | `/invoices/:id/print` | A P F | Data untuk halaman invoice siap cetak (invoice + project + client) |
| PUT | `/invoices/:id` | A F | `{ tahap?, jumlah_tagihan?, tgl_terbit?, jatuh_tempo? }` |
| DELETE | `/invoices/:id` | A F | Ditolak jika sudah ada pembayaran |
| POST | `/invoices/refresh-status` | A F | Hitung ulang status terlambat |
| GET | `/invoices/:id/payments` | A P F | |
| POST | `/invoices/:id/payments` | A F | `{ tgl_bayar, jumlah, metode: transfer/tunai/qris/kartu, bukti_ref? }` lewat `sp_catat_pembayaran`. Bayar berlebih → 409. Response = tagihan terbaru |
| GET | `/payments` | A P F | Semua pembayaran. Filter: `metode`, `project_id`, `from`, `to` |
| DELETE | `/payments/:id` | A F | Koreksi salah input |
| GET | `/honors` | A F | Honor per crew per project. Filter: `crew_id`, `project_id`, `status_bayar_honor`, `bulan` |
| GET | `/honors/summary?from=&to=` | A F | Rekap per crew per bulan (F-34) |

## Dashboard, laporan, audit

| Method | Endpoint | Peran | Keterangan |
|---|---|---|---|
| GET | `/dashboard` | A P F | `kartu`, `jadwal_7_hari`, `peringatan`, `grafik`. Angka keuangan hanya untuk A/F; produser dapat `project_saya` |
| GET | `/reports` | A P F | Daftar laporan yang boleh dibuka peran ini |
| GET | `/reports/:nama?from=&to=` | sesuai laporan | Data laporan, `meta.columns` = urutan kolom |
| GET | `/reports/:nama/export?from=&to=` | sesuai laporan | Unduh CSV |
| POST | `/reports/refresh` | A F | Refresh `mv_pendapatan_bulanan` |
| GET | `/audit-logs` | A | Filter: `nama_tabel`, `aksi`, `user_id`, `record_id`, `from`, `to`. Default terbaru dulu |
| GET | `/audit-logs/:id` | A | |

### Daftar laporan

| `:nama` | No | Peran |
|---|---|---|
| `ringkasan-project` | Q1 | A P F |
| `status-keuangan-project` | Q2 | A F |
| `tagihan-terlambat` | Q3 | A F |
| `bentrok-crew` | Q4a | A P |
| `jadwal-bersamaan` | Q4b | A P |
| `alat-hampir-habis` (pakai `?tanggal=`) | Q5 | A P |
| `alat-terpopuler` | Q6a | A P |
| `lokasi-terpopuler` | Q6b | A P |
| `ranking-crew` | Q7 | A P F |
| `client-teratas` | Q8 | A F |
| `pendapatan-bulanan` | Q9 | A F |
| `project-per-jenis` | Q10 | A P F |
| `crew-tanpa-project` | Q11 | A P |
| `honor-belum-dibayar` | Q12 | A F |
| `pendapatan-per-jenis` | MV | A F |

## Catatan untuk frontend (Alicia)

- Simpan `token` setelah login (mis. `localStorage`), kirim di header `Authorization` setiap request.
  Jika dapat 401, arahkan ke halaman login.
- Tampilkan menu sesuai `user.peran` (lihat matriks PRD bagian 4).
- Untuk tombol ubah status project, pakai `status_berikutnya` dari `GET /projects/:id`.
- Pesan `error.message` sudah berbahasa Indonesia dan bisa langsung ditampilkan di toast.
  Untuk form, `error.details` berisi `{ field, message }` per kolom.
- Status tagihan untuk badge: pakai `status_efektif` (sudah memperhitungkan terlambat hari ini).
- Kalender: `GET /schedules?from=...&to=...&limit=100`.
