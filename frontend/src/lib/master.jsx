// Konfigurasi halaman data master. Nama field mengikuti kolom database.
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui';
import { rupiah } from './format';
import { KONDISI_ALAT, opsiDari } from './konstanta';

const telp = { nama: 'no_telp', label: 'No. telepon', tipe: 'telp', wajib: true };
const area = (nama, label) => ({ nama, label, tipe: 'area', penuh: true });
const redup = (k) => (r) => <span className="text-redup">{r[k] || '-'}</span>;

export const CLIENT = {
  path: '/clients', id: 'client_id', nama: 'nama_client', satuan: 'client', aktif: true, cari: 'Cari nama, perusahaan, email',
  kolom: [
    { kunci: 'nama_client', label: 'Nama', urut: true, isi: (r) => <Link className="tautan" to={`/client/${r.client_id}`}>{r.nama_client}</Link> },
    { kunci: 'perusahaan', label: 'Perusahaan', urut: true, isi: (r) => r.perusahaan ?? <span className="text-redup">Perorangan</span> },
    { kunci: 'no_telp', label: 'Telepon' },
    { kunci: 'email', label: 'Email' },
  ],
  fields: [
    { nama: 'nama_client', label: 'Nama client', wajib: true, maks: 100 },
    { nama: 'perusahaan', label: 'Perusahaan', maks: 100, petunjuk: 'Kosongkan untuk client perorangan' },
    telp, { nama: 'email', label: 'Email', tipe: 'email' }, area('alamat', 'Alamat'),
  ],
};

export const CREW = {
  path: '/crews', id: 'crew_id', nama: 'nama_crew', satuan: 'crew', aktif: true, cari: 'Cari nama atau email',
  filter: [{ nama: 'jabatan_id', label: 'Jabatan', sumber: 'jabatan' }],
  label: (r) => ({ jabatan_id: r.nama_jabatan }),
  kolom: [
    { kunci: 'nama_crew', label: 'Nama', urut: true, isi: (r) => <Link className="tautan" to={`/crew/${r.crew_id}`}>{r.nama_crew}</Link> },
    { kunci: 'nama_jabatan', label: 'Jabatan', urut: true },
    { kunci: 'no_telp', label: 'Telepon' },
    { kunci: 'email', label: 'Email' },
  ],
  fields: [
    { nama: 'nama_crew', label: 'Nama crew', wajib: true, maks: 100 },
    { nama: 'jabatan_id', label: 'Jabatan utama', tipe: 'pilih', sumber: 'jabatan', wajib: true },
    telp, { nama: 'email', label: 'Email', tipe: 'email' },
  ],
};

export const ALAT = {
  path: '/equipment', id: 'alat_id', nama: 'nama_alat', satuan: 'alat', awal: { kondisi: 'baik' }, cari: 'Cari kode, nama, merk',
  filter: [{ nama: 'kategori_id', label: 'Kategori', sumber: 'kategori' }, { nama: 'kondisi', label: 'Kondisi', opsi: opsiDari(KONDISI_ALAT) }],
  label: (r) => ({ kategori_id: r.nama_kategori }),
  kolom: [
    { kunci: 'kode_alat', label: 'Kode', urut: true, kelas: 'whitespace-nowrap' },
    { kunci: 'nama_alat', label: 'Nama alat', urut: true },
    { kunci: 'merk', label: 'Merk' },
    { kunci: 'nama_kategori', label: 'Kategori', urut: true },
    { kunci: 'stok', label: 'Stok', urut: true, kanan: true },
    { kunci: 'kondisi', label: 'Kondisi', isi: (r) => <Badge status={r.kondisi} /> },
  ],
  fields: [
    { nama: 'kode_alat', label: 'Kode alat', wajib: true, maks: 20 },
    { nama: 'nama_alat', label: 'Nama alat', wajib: true, maks: 100 },
    { nama: 'merk', label: 'Merk', maks: 50 },
    { nama: 'kategori_id', label: 'Kategori', tipe: 'pilih', sumber: 'kategori', wajib: true },
    { nama: 'stok', label: 'Stok', tipe: 'angka', min: 0, wajib: true },
    { nama: 'kondisi', label: 'Kondisi', tipe: 'pilih', opsi: opsiDari(KONDISI_ALAT), wajib: true },
  ],
};

const referensi = (path, id, nama, satuan, judul) => ({
  path, id, nama, satuan, izin: 'referensi.tulis', cari: `Cari ${satuan}`,
  kolom: [{ kunci: nama, label: judul, urut: true, kelas: 'whitespace-nowrap font-medium' }, { kunci: 'deskripsi', label: 'Deskripsi', isi: redup('deskripsi') }],
  fields: [{ nama, label: judul, wajib: true, maks: 50, penuh: true }, area('deskripsi', 'Deskripsi')],
});

export const DATA_MASTER = {
  lokasi: ['Lokasi', {
    path: '/locations', id: 'lokasi_id', nama: 'nama_lokasi', satuan: 'lokasi', aktif: true, cari: 'Cari nama, kota, alamat',
    kolom: [
      { kunci: 'nama_lokasi', label: 'Lokasi', urut: true, isi: (r) => <><p className="font-medium">{r.nama_lokasi}</p><p className="text-[13px] text-redup">{r.alamat}</p></> },
      { kunci: 'kota', label: 'Kota', urut: true },
      { kunci: 'kontak_pengelola', label: 'Kontak pengelola' },
      { kunci: 'biaya_sewa', label: 'Sewa per hari', urut: true, kanan: true, isi: (r) => rupiah(r.biaya_sewa) },
    ],
    fields: [
      { nama: 'nama_lokasi', label: 'Nama lokasi', wajib: true, maks: 100 },
      { nama: 'kota', label: 'Kota', wajib: true, maks: 50 },
      { nama: 'biaya_sewa', label: 'Biaya sewa per hari', tipe: 'uang', wajib: true, petunjuk: 'Isi 0 kalau gratis' },
      { nama: 'kontak_pengelola', label: 'Kontak pengelola', maks: 100 },
      { ...area('alamat', 'Alamat'), wajib: true },
    ],
  }],
  produser: ['Produser', {
    path: '/producers', id: 'produser_id', nama: 'nama_produser', satuan: 'produser', aktif: true, izin: 'referensi.tulis', cari: 'Cari nama atau email',
    kolom: [
      { kunci: 'nama_produser', label: 'Nama', urut: true, kelas: 'font-medium' },
      { kunci: 'no_telp', label: 'Telepon' }, { kunci: 'email', label: 'Email' },
      { kunci: 'project_aktif', label: 'Project berjalan', kanan: true },
    ],
    fields: [{ nama: 'nama_produser', label: 'Nama produser', wajib: true, maks: 100 }, telp, { nama: 'email', label: 'Email', tipe: 'email', wajib: true }],
  }],
  jabatan: ['Jabatan', referensi('/positions', 'jabatan_id', 'nama_jabatan', 'jabatan', 'Jabatan')],
  'jenis-project': ['Jenis project', referensi('/project-types', 'jenis_id', 'nama_jenis', 'jenis project', 'Jenis project')],
  'kategori-alat': ['Kategori alat', referensi('/equipment-categories', 'kategori_id', 'nama_kategori', 'kategori alat', 'Kategori alat')],
};
