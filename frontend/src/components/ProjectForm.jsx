import { post, put } from '../api/http';
import { useAuth } from '../context/Auth';
import { ModalForm } from './Form';

export default function ProjectForm({ project, onSelesai, onTutup }) {
  const { user } = useAuth();
  const fields = [
    { nama: 'judul_project', label: 'Judul project', wajib: true, maks: 150, penuh: true },
    { nama: 'client_id', label: 'Client', tipe: 'pilih', sumber: 'client', wajib: true },
    { nama: 'jenis_id', label: 'Jenis project', tipe: 'pilih', sumber: 'jenis', wajib: true },
    // Untuk akun produser, backend mengisi produser dari akunnya sendiri.
    ...(user.peran === 'admin' ? [{ nama: 'produser_id', label: 'Produser', tipe: 'pilih', sumber: 'produser', wajib: true }] : []),
    { nama: 'nilai_project', label: 'Nilai project', tipe: 'uang', min: 1, wajib: true },
    { nama: 'tgl_mulai', label: 'Tanggal mulai', tipe: 'tanggal', wajib: true },
    { nama: 'tgl_selesai', label: 'Tanggal selesai', tipe: 'tanggal', cek: (v, isi) => (isi.tgl_mulai && v < isi.tgl_mulai ? 'Tidak boleh sebelum tanggal mulai' : null) },
    { nama: 'catatan', label: 'Catatan', tipe: 'area', penuh: true },
  ];
  return (
    <ModalForm judul={project ? 'Ubah project' : 'Tambah project'} fields={fields} awal={project ?? {}} lebar="max-w-2xl"
      label={project && { client_id: project.nama_client, jenis_id: project.nama_jenis, produser_id: project.nama_produser }}
      simpan={(b) => (project ? put(`/projects/${project.project_id}`, b) : post('/projects', b))}
      pesan={(p) => (project ? 'Perubahan tersimpan' : `Project ${p.kode_project} dibuat dengan status Draft`)}
      onSelesai={onSelesai} onTutup={onTutup} />
  );
}
