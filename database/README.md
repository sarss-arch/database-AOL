# Database SetLoka (Kelompok 1, LB20)

Skema PostgreSQL 18 (diuji di PostgreSQL 16.15) untuk Production House Management System.
18 tabel, 7 ENUM, 11 trigger function, 4 function, 2 procedure, 4 view, 1 materialized view, 4 role.

## Urutan menjalankan

| Urutan | File | Isi |
|---|---|---|
| 1 | `ddl.sql` | ekstensi (`btree_gist`, `pgcrypto`), ENUM, 18 tabel + constraint, index |
| 2 | `functions.sql` | function, trigger, stored procedure |
| 3 | `views.sql` | 4 view + `mv_pendapatan_bulanan` |
| 4 | `dml.sql` | data dummy (jumlah baris ada di komentar atas file) |
| 5 | `roles.sql` | role dan GRANT |
| opsional | `queries.sql` | 12 query kompleks (Chapter 5) |
| opsional | `demo_salah.sql` | skrip input salah TD-01..TD-12, untuk psql (pesan NOTICE, otomatis di-ROLLBACK) |
| opsional | `demo_salah_sqleditor.sql` | sama, tapi untuk SQL Editor Supabase: hasil jadi SATU tabel, tanpa perintah psql |
| opsional | `reset.sql` | hapus semua objek untuk mengulang dari nol |
| opsional | `hapus_client.sql` | hapus satu client beserta semua project-nya (isi `v_client` dulu) |
| opsional | `hapus_transaksi.sql` | kosongkan project, jadwal, tagihan, pembayaran, audit; data master tetap |
| opsional | `hapus_semua_data.sql` | kosongkan semua tabel; lanjutkan dengan `dml.sql` untuk data dummy awal |

Cara cepat (psql, dari folder ini):

```bash
createdb prodhouse
psql -d prodhouse -v ON_ERROR_STOP=1 -f setup.sql
psql -d prodhouse -f queries.sql
psql -d prodhouse -f demo_salah.sql      # lihat pesan NOTICE: DITOLAK = aturan bekerja
```

Di pgAdmin/DBeaver jalankan file satu per satu sesuai urutan (`setup.sql` memakai `\i`, hanya psql).
PostgreSQL 18 lewat Docker: `docker run -e POSTGRES_PASSWORD=<isi_sendiri> -p 5432:5432 postgres:18`.

## Akun demo aplikasi

Password semua akun: `demo12345` (disimpan sebagai hash bcrypt, kompatibel dengan library `bcrypt` Node.js).
`admin@prodhouse.id`, `finance@prodhouse.id`, `rizky.hakim@prodhouse.id`, `nadia.permata@prodhouse.id`, `yoga.aditya@prodhouse.id`.

## Catatan untuk Backend (Saras)

- Konflik jadwal, crew, dan stok memakai SQLSTATE **23P01** (juga dipakai EXCLUDE): petakan ke HTTP 409.
  Pesan sudah berbahasa Indonesia dan memuat kode aturan, mis. `[AB-09] Stok Sony FX6 tidak cukup ...`.
- Aturan lain: `P0001` + `[AB-xx]` di pesan (tagihan melebihi nilai project, DP belum lunas, dll.).
  `23505` = duplikat (UNIQUE), `23503` atau `23001` = masih dipakai (FK RESTRICT, tergantung versi PostgreSQL), `23514` = CHECK gagal.
- Tombol hapus client, produser, lokasi, dan crew: jangan `DELETE`, pakai `UPDATE ... SET is_active = false` (AB-16).
  Kalau tetap `DELETE`, tangkap `23503`/`23001` dan balas HTTP 409. `ON DELETE RESTRICT` jangan dihapus dari `ddl.sql`.
- Agar audit_log tahu siapa pelakunya, set di awal transaksi: `SELECT set_config('app.user_id', '<user_id>', true);`
- Catat pembayaran lewat `CALL sp_catat_pembayaran(tagihan_id, tgl, jumlah, metode, bukti_ref)`.
  Status tagihan, pengecekan bayar berlebih, dan rollback ditangani database.
- `kode_project` dan `no_invoice` jangan diisi dari aplikasi; trigger yang membuatnya.
- Project baru selalu `draft`. Perubahan status hanya mengikuti alur di PRD 7.2; produksi butuh DP lunas, selesai butuh semua tagihan lunas.
- Refresh laporan bulanan: `REFRESH MATERIALIZED VIEW CONCURRENTLY mv_pendapatan_bulanan;`
- Status `terlambat` bergantung tanggal hari ini. `v_status_tagihan.status_efektif` selalu terbaru;
  kolom `tagihan.status` diperbarui saat ada perubahan atau saat `CALL sp_refresh_status_tagihan();` (jalankan harian).
- Jangan commit password/connection string ke GitHub. Contoh login role ada di akhir `roles.sql`.

## Keputusan desain di titik yang PRD belum tegas

- `sisa_tagihan` = total ditagih − total dibayar. `sisa_dari_nilai_project` = nilai project − total dibayar (keduanya ada di Q2).
- Jadwal berstatus `batal` tidak dihitung untuk bentrok lokasi/crew, stok alat, dan biaya sewa.
- `record_id` di audit_log untuk `project_crew` = `project_id` (PK-nya gabungan); detail lengkap ada di JSONB.
- Nomor project memakai tahun `tgl_mulai` (PRJ-2026-001), nomor invoice memakai tahun `tgl_terbit` (INV-2026-0001).

## Batasan yang diketahui

- Mengubah tanggal/jam sebuah jadwal setelah crew atau alat dialokasikan belum dicek ulang oleh trigger
  (EXCLUDE lokasi tetap berlaku). Jika perlu, ubah lewat hapus-dan-buat-ulang alokasi.
- Menurunkan `nilai_project` di bawah total tagihan yang sudah terbit tidak ditolak trigger.

## Backup dan restore (M12)

```bash
pg_dump -Fc -d prodhouse -f prodhouse_backup.dump          # backup (format custom)
createdb prodhouse_restore
pg_restore -d prodhouse_restore --no-owner prodhouse_backup.dump
pg_dump -d prodhouse --schema-only -f prodhouse_schema.sql # hanya struktur
```

## Pengujian

| ID | Skenario | Hasil |
|---|---|---|
| TD-01..TD-12 | lihat `demo_salah.sql` | semua ditolak/berhasil sesuai PRD 19.1 |
| TD-13 | `setup.sql` di database kosong, dan ulang setelah `reset.sql` | tanpa error |
