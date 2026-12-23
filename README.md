# SetLoka

Sistem manajemen production house berbasis PostgreSQL. SetLoka menyatukan data project, crew, jadwal syuting, peralatan, dan keuangan dalam satu database.

Final Project Database Technology, Kelompok 1, kelas LB20, BINUS University.

## Tautan

| Isi | Tautan |
|---|---|
| Website | https://setloka.vercel.app |
| Kode program dan query | https://github.com/sarss-arch/database-AOL |
| Video presentasi | https://drive.google.com/drive/folders/1fpAKodcGGK62kI8Yl01cPficmVZzgHHe |
| Diagram ERD (draw.io) | https://drive.google.com/drive/folders/1QH4UeprlB1hxWWuYNPxP3q97Wcb0r3cd |
| Drive kelompok (dataset, laporan, PPT) | [https://drive.google.com/drive/folders/1foTVJKJnYSUi5SnQzrrT0cY_lxAh4C2_](https://drive.google.com/drive/folders/1foTVJKJnYSUi5SnQzrrT0cY_lxAh4C2_?usp=sharing) |

## Akun demo

| Peran | Email | Password | Akses |
|---|---|---|---|
| Admin | admin@prodhouse.id | demo12345 | Semua data, akun pengguna, dan audit log |
| Finance | finance@prodhouse.id | demo12345 | Tagihan, pembayaran, dan honor crew |
| Produser | rizky.hakim@prodhouse.id | demo12345 | Crew, jadwal, dan alat di project miliknya |

Semua data di aplikasi adalah data dummy.

## Isi folder

| Folder | Isi |
|---|---|
| `database/` | Struktur tabel, data, trigger, view, dan query SQL |
| `backend/` | REST API dengan Node.js dan Express |
| `frontend/` | Tampilan web dengan React dan Vite |
| `api/`, `vercel.json` | Pengaturan deploy ke Vercel |

### File database

| File | Isi |
|---|---|
| `database/ddl.sql` | 18 tabel, constraint, dan index |
| `database/functions.sql` | Function, trigger, dan stored procedure |
| `database/views.sql` | 4 view dan 1 materialized view |
| `database/dml.sql` | Data dummy |
| `database/roles.sql` | 4 role database dan hak aksesnya |
| `database/queries.sql` | 12 query kompleks |
| `database/demo_salah.sql` | Pengujian input yang salah |

## Cara menjalankan

Kebutuhan: Node.js 20.6 atau lebih baru dan PostgreSQL.

### 1. Database

Jalankan dari folder `database/`:

```bash
createdb -U postgres setloka
psql -U postgres -d setloka -v ON_ERROR_STOP=1 -f setup.sql
```

`setup.sql` hanya bisa dijalankan lewat `psql`. Kalau memakai pgAdmin, buat database `setloka`, lalu jalankan file satu per satu dengan urutan `ddl.sql`, `functions.sql`, `views.sql`, `dml.sql`, `roles.sql`.

Untuk mencoba 12 query:

```bash
psql -U postgres -d setloka -f queries.sql
```

### 2. Backend

Dari folder `backend/`, salin `.env.example` menjadi `.env`, lalu isi:

| Nama | Isi |
|---|---|
| `DATABASE_URL` | `postgresql://postgres:PASSWORD@localhost:5432/setloka` |
| `JWT_SECRET` | Teks acak minimal 32 karakter |

```bash
npm install
npm run dev
```

API berjalan di http://localhost:3000/api/v1.

### 3. Frontend

Buka terminal kedua, lalu jalankan dari folder `frontend/`:

```bash
npm install
npm run dev
```

Buka http://localhost:5173 dan masuk dengan salah satu akun demo.

## Dokumentasi lain

- [Database](database/README.md)
- [Backend](backend/README.md)
- [Frontend](frontend/README.md)
- [Daftar endpoint API](backend/docs/API.md)

## Anggota

| Nama | NIM |
|---|---|
| Alicia Mustika Setyoayu | 2902654051 |
| Kyoko Angela Sientargo | 2902606651 |
| Matthew Rey Jansen Hadiwidjojo | 2902561363 |
| Ni Putu Saraswati | 2902624635 |
