// Hak akses di sisi tampilan, mengikuti matriks PRD bagian 4 dan aturan di backend.
// Backend tetap memeriksa ulang setiap request (403 kalau tidak berhak).
const A = 'admin', P = 'produser', F = 'finance';

const IZIN = {
  'master.tulis': [A, P],        // client, crew, lokasi, peralatan
  'referensi.tulis': [A],        // produser, jabatan, jenis project, kategori alat
  'master.hapus': [A],
  'project.buat': [A, P],
  'project.hapus': [A],
  'keuangan.tulis': [A, F],
  'honor.lihat': [A, F],
  'ketersediaan.lihat': [A, P],
  'admin': [A],
};
export const boleh = (user, izin) => IZIN[izin].includes(user?.peran);

/** Produser hanya boleh mengubah project yang ia pegang. */
export const pemilikProject = (user, project) =>
  user?.peran === A || (user?.peran === P && user.produser_id === project?.produser_id);

export const halamanAwal = (user) => ({ admin: '/dashboard', produser: '/dashboard', finance: '/tagihan' })[user?.peran] ?? '/dashboard';
