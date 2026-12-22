import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import ProjectForm from '../components/ProjectForm';
import Tabel from '../components/Tabel';
import { Badge, Kepala, Tab, Tombol } from '../components/ui';
import { useAuth } from '../context/Auth';
import { boleh } from '../lib/akses';
import { rupiah, tgl } from '../lib/format';
import { opsiDari, STATUS_PROJECT } from '../lib/konstanta';

const KOLOM = [
  { kunci: 'kode_project', label: 'Kode', urut: true, kelas: 'whitespace-nowrap' },
  { kunci: 'judul_project', label: 'Project', urut: true, isi: (r) => <><Link className="tautan" to={`/project/${r.project_id}`}>{r.judul_project}</Link><p className="text-[13px] text-redup">{r.nama_jenis}</p></> },
  { kunci: 'nama_client', label: 'Client', urut: true },
  { kunci: 'nama_produser', label: 'Produser' },
  { kunci: 'status', label: 'Status', urut: true, isi: (r) => <Badge status={r.status} /> },
  { kunci: 'tgl_mulai', label: 'Mulai', urut: true, kelas: 'whitespace-nowrap', isi: (r) => tgl(r.tgl_mulai) },
  { kunci: 'nilai_project', label: 'Nilai', urut: true, kanan: true, isi: (r) => rupiah(r.nilai_project) },
];

export default function ProjectList() {
  const { user } = useAuth();
  const produser = user.peran === 'produser';
  const [milik, setMilik] = useState(produser);
  const [form, setForm] = useState(false);
  const pindah = useNavigate();
  return (
    <>
      <Kepala judul="Project">{boleh(user, 'project.buat') && <Tombol jenis="utama" ikon={Plus} onClick={() => setForm(true)}>Tambah project</Tombol>}</Kepala>
      {produser && <Tab label="Cakupan project" aktif={milik ? 'saya' : 'semua'} onPilih={(k) => setMilik(k === 'saya')} pilihan={[['saya', 'Project saya'], ['semua', 'Semua project']]} />}
      <Tabel key={String(milik)} path="/projects" query={milik ? { mine: true } : {}} kolom={KOLOM} cari="Cari judul, kode, client" urutAwal="tgl_mulai" arahAwal="desc" idBaris={(r) => r.project_id}
        filter={[
          { nama: 'status', label: 'Status', opsi: opsiDari(STATUS_PROJECT) },
          { nama: 'client_id', label: 'Client', sumber: 'client' },
          ...(milik ? [] : [{ nama: 'produser_id', label: 'Produser', sumber: 'produser' }]),
        ]} rentang="Mulai" />
      {form && <ProjectForm onTutup={() => setForm(false)} onSelesai={(p) => pindah(`/project/${p.project_id}`)} />}
    </>
  );
}
