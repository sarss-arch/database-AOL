import { Link, useParams } from 'react-router-dom';
import { get } from '../api/http';
import Tabel from '../components/Tabel';
import { Angka, Badge, BadgeAktif, Kepala, Panel, Rincian, Tunggu } from '../components/ui';
import { rupiah, tgl } from '../lib/format';
import { useApi } from '../lib/useApi';

const KOLOM = [
  { kunci: 'kode_project', label: 'Kode', kelas: 'whitespace-nowrap' },
  { kunci: 'judul_project', label: 'Project', isi: (r) => <Link className="tautan" to={`/project/${r.project_id}`}>{r.judul_project}</Link> },
  { kunci: 'status', label: 'Status', isi: (r) => <Badge status={r.status} /> },
  { kunci: 'tgl_mulai', label: 'Mulai', kelas: 'whitespace-nowrap', isi: (r) => tgl(r.tgl_mulai) },
  { kunci: 'nilai_project', label: 'Nilai project', kanan: true, isi: (r) => rupiah(r.nilai_project) },
  { kunci: 'total_dibayar', label: 'Dibayar', kanan: true, isi: (r) => rupiah(r.total_dibayar) },
  { kunci: 'sisa_tagihan', label: 'Sisa tagihan', kanan: true, isi: (r) => rupiah(r.sisa_tagihan) },
];

export default function ClientProfil() {
  const { id } = useParams();
  const api = useApi(() => get(`/clients/${id}/projects`), [id]);
  return (
    <Tunggu api={api}>
      {({ client, projects, total_project, total_nilai }) => (
        <>
          <Kepala judul={client.nama_client} kembali={['/client', 'Client']} sub={client.perusahaan ?? 'Perorangan'}><BadgeAktif aktif={client.is_active} /></Kepala>
          <Angka className="mb-6" isi={[
            { label: 'Project', nilai: total_project, ket: 'tidak termasuk yang batal' },
            { label: 'Total nilai project', nilai: rupiah(total_nilai) },
            { label: 'Sisa tagihan', nilai: rupiah(projects.filter((p) => p.status !== 'batal').reduce((s, p) => s + p.sisa_tagihan, 0)) },
          ]} />
          <Panel judul="Kontak" className="mb-6"><Rincian className="sm:grid-cols-3" isi={[['Telepon', client.no_telp], ['Email', client.email], ['Alamat', client.alamat]]} /></Panel>
          <h2 className="judul-bagian mb-3">Riwayat project</h2>
          <Tabel rows={projects} kolom={KOLOM} urutAwal="tgl_mulai" arahAwal="desc" idBaris={(r) => r.project_id} kosong="Client ini belum punya project." />
        </>
      )}
    </Tunggu>
  );
}
