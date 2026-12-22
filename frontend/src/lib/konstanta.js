// Label dan warna untuk semua ENUM di database (PRD 12.2).
// Warna badge: abu = belum jalan, biru = berjalan, hijau = beres, kuning = perlu perhatian, merah = batal/terlambat.
export const STATUS = {
  // status_project
  draft: ['Draft', 'abu'],
  konfirmasi: ['Konfirmasi', 'biru'],
  pra_produksi: ['Pra-produksi', 'biru'],
  produksi: ['Produksi', 'biru'],
  pasca_produksi: ['Pasca-produksi', 'biru'],
  selesai: ['Selesai', 'hijau'],
  batal: ['Batal', 'merah'],
  // status_jadwal
  terjadwal: ['Terjadwal', 'biru'],
  ditunda: ['Ditunda', 'kuning'],
  // status_tagihan
  belum_bayar: ['Belum bayar', 'abu'],
  sebagian: ['Sebagian', 'biru'],
  lunas: ['Lunas', 'hijau'],
  terlambat: ['Terlambat', 'merah'],
  // kondisi_alat
  baik: ['Baik', 'hijau'],
  maintenance: ['Maintenance', 'kuning'],
  rusak: ['Rusak', 'merah'],
};
export const labelStatus = (s) => STATUS[s]?.[0] ?? s;

export const ALUR_PROJECT = ['draft', 'konfirmasi', 'pra_produksi', 'produksi', 'pasca_produksi', 'selesai'];
export const STATUS_PROJECT = [...ALUR_PROJECT, 'batal'];
export const STATUS_JADWAL = ['terjadwal', 'selesai', 'ditunda', 'batal'];
export const STATUS_TAGIHAN = ['belum_bayar', 'sebagian', 'lunas', 'terlambat'];
export const KONDISI_ALAT = ['baik', 'maintenance', 'rusak'];
export const TAHAP = { dp: 'DP', termin: 'Termin', pelunasan: 'Pelunasan' };
export const METODE = { transfer: 'Transfer', tunai: 'Tunai', qris: 'QRIS', kartu: 'Kartu' };
export const PERAN = { admin: 'Admin', produser: 'Produser', finance: 'Finance' };
export const AKSI = { INSERT: 'Tambah', UPDATE: 'Ubah', DELETE: 'Hapus' };
export const TABEL_AUDIT = { project: 'Project', tagihan: 'Tagihan', pembayaran: 'Pembayaran', project_crew: 'Crew project' };

export const opsiDari = (daftar) =>
  (Array.isArray(daftar) ? daftar.map((v) => ({ value: v, label: labelStatus(v) }))
    : Object.entries(daftar).map(([value, label]) => ({ value, label })));

// Setiap project punya warna tetap di kalender dan call sheet, diambil dari nomor kode project.
const WARNA = ['#2673b0', '#a9512a', '#2a7a58', '#8450a8', '#a63a62', '#806411', '#1b7585', '#5a5fc0', '#637119', '#ad3f49', '#556f88', '#8f4f8a'];
export const warnaProject = (kode = '') => WARNA[(Number(kode.split('-').pop()) || 0) % WARNA.length];
