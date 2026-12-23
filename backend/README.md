# Backend SetLoka (Kelompok 1, LB20)

REST API untuk SetLoka: Node.js 20+ + Express 5 + PostgreSQL (Supabase).
Semua modul PRD bagian 8 sudah ada: M1 login & hak akses sampai M12 audit log.

| Lapisan | Library |
|---|---|
| Server | Express 5, helmet, cors, morgan, express-rate-limit |
| Database | pg (node-postgres), connection pool |
| Login | bcryptjs (hash), jsonwebtoken (JWT 8 jam) |
| Validasi | zod |
| Test | node:test + supertest (40 test) |

---

## Langkah 1 – Persiapan (sekali saja)

1. Install **Node.js 20 atau lebih baru**: https://nodejs.org (pilih LTS). Cek di terminal:
   ```bash
   node -v
   ```
2. Clone repo dan masuk ke folder backend:
   ```bash
   git clone https://github.com/sarss-arch/database-AOL.git
   cd database-AOL/backend
   ```
3. Install library:
   ```bash
   npm install
   ```

## Langkah 2 – Hubungkan ke database Supabase

Database sudah dibuat Kyoko di Supabase (tabel, trigger, view, data dummy). Backend cukup terhubung.

1. Salin contoh konfigurasi:
   ```bash
   cp .env.example .env
   ```
2. Buka `.env` lalu isi:
   - `DATABASE_URL` = connection string dari Kyoko (Supabase → Project Settings → Database → Connection string, mode **Session pooler**, port 5432).
   - `JWT_SECRET` = string acak minimal 32 karakter. Buat dengan:
     ```bash
     node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
     ```
3. **Jangan pernah commit `.env`.** File ini sudah masuk `.gitignore`. Kalau connection string sempat dikirim lewat chat/grup, minta Kyoko *reset database password* di Supabase setelah demo.

## Langkah 3 – Jalankan server

```bash
npm run dev
```

Kalau berhasil muncul:

```
[db] terhubung ke database "postgres" (PostgreSQL 17.x)
[api] SetLoka API jalan di http://localhost:3000/api/v1
```

`npm run dev` otomatis restart setiap file disimpan. Untuk mode biasa: `npm start`.

Cek cepat di browser: http://localhost:3000/api/v1/health

## Langkah 4 – Coba login dan panggil endpoint

Akun demo (dibuat Kyoko di `dml.sql`), password semua **`demo12345`**:

| Email | Peran |
|---|---|
| admin@prodhouse.id | admin |
| finance@prodhouse.id | finance |
| rizky.hakim@prodhouse.id | produser |
| nadia.permata@prodhouse.id | produser |
| yoga.aditya@prodhouse.id | produser |

**Pakai Postman (disarankan):** Import `docs/SetLoka-API.postman_collection.json`.
Jalankan request **Auth → Login (admin)** dulu; token otomatis disimpan dan dipakai request lain.

**Atau pakai curl:**

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@prodhouse.id","password":"demo12345"}'
```

Salin `data.token` dari hasilnya, lalu:

```bash
curl http://localhost:3000/api/v1/projects -H "Authorization: Bearer TOKEN_TADI"
```

Daftar lengkap endpoint ada di [docs/API.md](docs/API.md).

## Langkah 5 – Jalankan test otomatis

Test **menghapus dan mengisi ulang** database, jadi wajib pakai PostgreSQL **lokal**, bukan Supabase
(test akan menolak jalan kalau alamatnya bukan localhost).

1. Buat database kosong di PostgreSQL lokal (pgAdmin atau terminal):
   ```bash
   createdb -U postgres setloka_test
   ```
2. Jalankan test (ganti `PASSWORD` dengan password postgres lokal kamu):
   ```bash
   TEST_DATABASE_URL=postgresql://postgres:PASSWORD@localhost:5432/setloka_test npm test
   ```
   Test otomatis menjalankan `reset.sql`, `ddl.sql`, `functions.sql`, `views.sql`, `dml.sql` dari folder `database/`.

Hasil yang diharapkan: `pass 40, fail 0`. Test mencakup PRD 19.2 (TA-01 s.d. TA-08) dan aturan database
TD-02 s.d. TD-10 yang dipicu lewat API.

---

## Struktur folder

```
backend/
├── src/
│   ├── server.js            # titik masuk: cek koneksi DB, start server, job refresh status tagihan
│   ├── app.js               # susunan middleware dan semua route /api/v1
│   ├── config/env.js        # baca & cek .env
│   ├── db/pool.js           # connection pool, withTransaction (+ app.user_id untuk audit)
│   ├── middleware/
│   │   ├── auth.js          # JWT: authenticate, authorize('admin', ...)
│   │   └── errorHandler.js  # terjemahkan error PostgreSQL -> HTTP + pesan Indonesia
│   ├── utils/
│   │   ├── http.js          # format response, validasi, pagination/search/sort
│   │   └── httpError.js
│   └── modules/
│       ├── auth.routes.js       # M1 login, /me
│       ├── users.routes.js      # M1 kelola akun (admin)
│       ├── crudFactory.js       # CRUD generik data master
│       ├── master.routes.js     # M3 + M7 data master, inventaris, maintenance, ketersediaan
│       ├── access.js            # cek kepemilikan project untuk produser
│       ├── projects.routes.js   # M4 project, M5 crew project, M9 tandai honor
│       ├── schedules.routes.js  # M6 jadwal, M7 alat per jadwal, crew per jadwal
│       ├── finance.routes.js    # M8 tagihan & pembayaran, M9 rekap honor
│       ├── dashboard.routes.js  # M2
│       ├── reports.routes.js    # M10 12 query + CSV
│       └── audit.routes.js      # M12
├── tests/                   # test integrasi
└── docs/                    # API.md + koleksi Postman
```

## Cara backend bekerja dengan database Kyoko

- **Aturan bisnis dijaga database, backend menerjemahkan errornya.** Contoh: trigger stok menolak
  alokasi alat → PostgreSQL `23P01` → API membalas `409 SCHEDULE_CONFLICT` dengan pesan dari trigger,
  mis. `[AB-09] Stok Sony FX6 tidak cukup ...`. Pemetaan lengkap di `src/middleware/errorHandler.js`.
- **Audit log tahu siapa pelakunya.** Setiap perubahan data dijalankan di `withTransaction(userId, ...)`
  yang memanggil `set_config('app.user_id', ...)` sehingga trigger audit mengisi `audit_log.user_id`.
- **Pembayaran** dicatat lewat `CALL sp_catat_pembayaran(...)` (satu transaksi, status tagihan otomatis).
- **Kode otomatis**: `kode_project` dan `no_invoice` tidak dikirim dari aplikasi; trigger yang membuat.
- **Status terlambat**: saat server start dan tiap 6 jam, backend menghitung ulang status tagihan yang
  berubah karena tanggal (hanya baris yang berubah, supaya audit log tidak penuh).

### Hal yang ditambahkan backend (belum dijaga trigger)

| Aturan | Di mana |
|---|---|
| Tanggal jadwal harus di dalam rentang tanggal project (PRD M6) | `schedules.routes.js` |
| Ubah tanggal/jam/status jadwal → cek ulang bentrok crew dan stok alat yang sudah dialokasikan | `recheckAllocations` di `schedules.routes.js` |
| Nilai project tidak boleh diturunkan di bawah total tagihan terbit | `PUT /projects/:id` |
| Crew harus terdaftar di project sebelum ditugaskan ke jadwal | `POST /schedules/:id/crews` |
| Produser hanya bisa mengubah project miliknya | `access.js` |
| Maintenance alat yang belum selesai mengubah kondisi alat jadi `maintenance`, selesai → `baik` | `master.routes.js` |

## Masalah yang sering muncul

| Gejala | Solusi |
|---|---|
| `Variabel lingkungan DATABASE_URL belum diisi` | File `.env` belum ada / salah folder. Harus di `backend/.env`. |
| `GAGAL terhubung ke database ... password authentication failed` | Password di `DATABASE_URL` salah atau sudah di-reset Kyoko. |
| `... timeout` saat konek Supabase | Cek internet; pastikan host `...pooler.supabase.com` dan port 5432. |
| `remaining connection slots are reserved` | Terlalu banyak koneksi. Matikan server lain yang jalan, atau turunkan `DB_POOL_MAX`. |
| Frontend kena error CORS | Tambahkan alamat frontend ke `CORS_ORIGIN` di `.env` (pisah koma). |
| `401 Sesi sudah berakhir` | Token berlaku 8 jam, login ulang. |
| `429 Terlalu banyak percobaan login` | Tunggu 15 menit (pembatasan 10 kali gagal per IP). |

## Deploy ke Vercel

`vercel.json` di folder utama repo membuat satu project: web dari `frontend/dist`, dan API Express lewat `api/index.js`.

Environment variable yang wajib diisi di Vercel:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | Connection string **Transaction pooler** Supabase (port **6543**, bukan 5432) |
| `JWT_SECRET` | String acak minimal 32 karakter |

Transaction pooler dipakai karena Vercel bisa menjalankan banyak salinan backend sekaligus, sedangkan Session pooler membatasi jumlah koneksi.
