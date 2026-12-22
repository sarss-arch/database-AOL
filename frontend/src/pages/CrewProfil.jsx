import { Link, useParams } from 'react-router-dom';
import { get } from '../api/http';
import Tabel from '../components/Tabel';
import { Angka, Badge, BadgeAktif, Kepala, Panel, Rincian, Tunggu } from '../components/ui';
import { rupiah, tgl } from '../lib/format';
import { useApi } from '../lib/useApi';

const KOLOM = [
  { kunci: 'kode_project', label: 'Kode', kelas: 'whitespace-nowrap' },
  { kunci: 'judul_project', label: 'Project', isi: (r) => <Link className="tautan" to={`/project/${r.project_id}`}>{r.judul_project}</Link> },
  { kunci: 'status_project', label: 'Status', isi: (r) => <Badge status={r.status_project} /> },
  { kunci: 'peran', label: 'Peran' },
  { kunci: 'honor', label: 'Honor', kanan: true, isi: (r) => rupiah(r.honor) },
  { kunci: 'status_bayar_honor', label: 'Pembayaran', isi: (r) => (r.status_bayar_honor ? <Badge warna="hijau">Dibayar {tgl(r.tgl_bayar_honor)}</Badge> : <Badge warna="abu">Belum dibayar</Badge>) },
];

export default function CrewProfil() {
  const { id } = useParams();
  const api = useApi(() => get(`/crews/${id}/projects`), [id]);
  return (
    <Tunggu api={api}>
      {({ crew, projects, total_project, total_honor, honor_belum_dibayar }) => (
        <>
          <Kepala judul={crew.nama_crew} kembali={['/crew', 'Crew']} sub={crew.nama_jabatan}><BadgeAktif aktif={crew.is_active} /></Kepala>
          <Angka className="mb-6" isi={[
            { label: 'Project diikuti', nilai: total_project },
            { label: 'Total honor', nilai: rupiah(total_honor) },
            { label: 'Honor belum dibayar', nilai: rupiah(honor_belum_dibayar) },
          ]} />
          <Panel judul="Kontak" className="mb-6"><Rincian isi={[['Telepon', crew.no_telp], ['Email', crew.email]]} /></Panel>
          <h2 className="judul-bagian mb-3">Riwayat project</h2>
          <Tabel rows={projects} kolom={KOLOM} urutAwal="kode_project" arahAwal="desc" idBaris={(r) => r.project_id} kosong="Crew ini belum pernah ikut project." />
        </>
      )}
    </Tunggu>
  );
}
