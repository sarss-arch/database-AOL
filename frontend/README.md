# Frontend HOUSE

Tampilan web untuk ProdHouse DB, terhubung ke `backend/` (Express) dan `database/` (PostgreSQL) di repository `database-AOL`.

React 18, Vite 6, Tailwind CSS 3, React Router 7, FullCalendar 6, Recharts 2, font Poppins.

## Menjalankan

Taruh folder `frontend` ini sejajar dengan `backend` dan `database`. Butuh Node.js 20 atau lebih baru.

1. Jalankan backend dulu sesuai `backend/README.md`, sampai muncul `ProdHouse API jalan di http://localhost:3000/api/v1`.
2. Buka terminal kedua:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. Buka http://localhost:5173 lalu masuk dengan akun demo dari `database/dml.sql` (password semua akun `demo12345`):

   | Email | Peran | Halaman pertama |
   |---|---|---|
   | admin@prodhouse.id | Admin | Dashboard |
   | nadia.permata@prodhouse.id | Produser | Dashboard |
   | finance@prodhouse.id | Finance | Tagihan |

Kalau backend memakai port lain, salin `.env.example` menjadi `.env`, ubah `VITE_BACKEND_URL`, lalu jalankan ulang `npm run dev`.

## Struktur

```
src/
├── api/http.js        semua request ke /api/v1: token, format error, unduh CSV
├── context/           Auth (login dan sesi), Umpan (toast dan konfirmasi)
├── components/        Tabel, Form, Modal, CallSheet, PitaStatus, form project/jadwal/tagihan,
│                      Layout (menu atas), Logo, TombolTema, Grafik
├── lib/
│   ├── akses.js       hak akses per peran (PRD bagian 4)
│   ├── konstanta.js   label dan warna semua ENUM
│   ├── master.jsx     kolom dan form data master
│   ├── format.js      Rupiah, tanggal, jam
│   └── useApi.js      ambil data dan isi dropdown
└── pages/             satu file per halaman (PRD bagian 16)
```

## Tema terang dan gelap

Tombol bulan/matahari di kanan atas mengganti tema. Pilihan tersimpan di browser (`house_tema`); awalnya terang.
Warna kedua tema ada di `src/index.css`: `:root` untuk terang, `[data-tema='gelap']` untuk gelap. `tailwind.config.js` hanya memberi nama warnanya (`bg-panel`, `text-redup`, dan seterusnya).

Logo ada di `src/assets`. Satu gambar dipakai di kedua tema, warnanya diatur oleh `--logo`.

## Halaman dan fitur PRD

| Halaman | Alamat | Fitur |
|---|---|---|
| Login | `/login` | F-01, F-02 |
| Dashboard | `/dashboard` | F-04 sampai F-07 |
| Project dan detail | `/project`, `/project/:id` | F-13 sampai F-17 |
| Kalender jadwal | `/jadwal` | F-18 sampai F-25 |
| Inventaris | `/inventaris` | F-26, F-27 |
| Client, Crew, Data master | `/client`, `/crew`, `/data-master` | F-08 sampai F-12 |
| Tagihan, pembayaran, cetak invoice | `/tagihan`, `/tagihan/:id/cetak` | F-28 sampai F-32 |
| Honor crew | `/honor` | F-33, F-34 |
| Laporan | `/laporan` | F-35 sampai F-37 |
| Pengguna, Audit log | `/pengguna`, `/audit` | F-03, F-41 |

Pencarian, filter, urut, dan pagination (F-38, F-39) ada di komponen `Tabel`.

## Masalah yang sering muncul

| Gejala | Solusi |
|---|---|
| "Server tidak bisa dihubungi" | Backend belum jalan, atau `VITE_BACKEND_URL` tidak sesuai port backend. |
| "Port backend sedang dipakai program lain" | Project lain berjalan di port 3000. Matikan dengan Ctrl+C di terminalnya, lalu jalankan backend HOUSE. |
| "Terlalu banyak percobaan login" | Backend membatasi 10 kali gagal per 15 menit. Tunggu, atau jalankan ulang backend. |
| Kembali ke halaman login | Token berlaku 8 jam. Masuk lagi. |
