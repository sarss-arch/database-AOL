import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { del, get, patch, post, put } from '../api/http';
import { ModalForm } from '../components/Form';
import JadwalDetail from '../components/JadwalDetail';
import JadwalForm from '../components/JadwalForm';
import PitaStatus from '../components/PitaStatus';
import ProjectForm from '../components/ProjectForm';
import Tabel from '../components/Tabel';
import { TagihanForm } from '../components/TagihanForm';
import { Angka, Badge, Kepala, Panel, Rincian, Tab, Tombol, TombolIkon, Tunggu } from '../components/ui';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { boleh, pemilikProject } from '../lib/akses';
import { rentangJam, rupiah, tgl } from '../lib/format';
import { labelStatus, TAHAP } from '../lib/konstanta';
import { useApi, useOpsi } from '../lib/useApi';

const TOMBOL_STATUS = {
  konfirmasi: 'Tandai dikonfirmasi client', pra_produksi: 'Mulai pra-produksi', produksi: 'Mulai produksi',
  pasca_produksi: 'Lanjut ke pasca-produksi', selesai: 'Selesaikan project', batal: 'Batalkan project',
};

function CrewForm({ project, crew, onSelesai, onTutup }) {
  const sudah = new Set(project.crew.map((c) => c.crew_id));
  const opsi = useOpsi(crew ? null : 'crew', { filter: (c) => !sudah.has(c.crew_id) });
  const path = `/projects/${project.project_id}/crews`;
  return (
    <ModalForm judul={crew ? `Ubah ${crew.nama_crew}` : 'Tambah crew ke project'} awal={crew ?? {}}
      fields={[
        ...(crew ? [] : [{ nama: 'crew_id', label: 'Crew', tipe: 'pilih', opsi, wajib: true, penuh: true }]),
        { nama: 'peran', label: 'Peran di project', wajib: true, maks: 50 },
        { nama: 'honor', label: 'Honor', tipe: 'uang', min: 0, wajib: true },
      ]}
      simpan={(b) => (crew ? put(`${path}/${crew.crew_id}`, b) : post(path, b))} pesan={crew ? 'Perubahan tersimpan' : 'Crew ditambahkan ke project'} onSelesai={onSelesai} onTutup={onTutup} />
  );
}

export default function ProjectDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { sukses, gagal, konfirmasi } = useUmpan();
  const pindah = useNavigate();
  const [cari, setCari] = useSearchParams();
  const tab = cari.get('tab') ?? 'info';
  const [modal, setModal] = useState(null); // { jenis, data }
  const [proses, setProses] = useState('');
  const api = useApi(() => get(`/projects/${id}`), [id]);
  const tutup = () => setModal(null);

  const ubahStatus = async (status) => {
    if (['batal', 'selesai'].includes(status)) {
      const ya = await konfirmasi({ judul: `${TOMBOL_STATUS[status]}?`, isi: 'Status ini tidak bisa diubah lagi setelah disimpan.', tombol: TOMBOL_STATUS[status], bahaya: status === 'batal' });
      if (!ya) return;
    }
    setProses(status);
    try { await patch(`/projects/${id}/status`, { status }); sukses(`Status project menjadi ${labelStatus(status)}`); api.muatUlang(); } catch (e) { gagal(e); }
    setProses('');
  };
  const hapusProject = async (p) => {
    if (!await konfirmasi({ judul: `Hapus ${p.kode_project}?`, isi: 'Project, crew, dan jadwalnya dihapus permanen.', tombol: 'Hapus project', bahaya: true })) return;
    try { await del(`/projects/${id}`); sukses(`${p.kode_project} dihapus`); pindah('/project'); } catch (e) { gagal(e); }
  };
  const lepasCrew = async (c) => {
    if (!await konfirmasi({ judul: `Keluarkan ${c.nama_crew}?`, isi: 'Crew ini juga dilepas dari semua jadwal di project ini.', tombol: 'Keluarkan', bahaya: true })) return;
    try { await del(`/projects/${id}/crews/${c.crew_id}`); sukses(`${c.nama_crew} dikeluarkan dari project`); api.muatUlang(); } catch (e) { gagal(e); }
  };

  return (
    <Tunggu api={api}>
      {(p) => {
        const r = p.ringkasan;
        const milik = pemilikProject(user, p);
        const bisaStatus = milik || user.peran === 'finance';
        const tertutup = ['selesai', 'batal'].includes(p.status);
        const alat = Object.values(p.jadwal.flatMap((j) => j.peralatan.map((a) => ({ ...a, tanggal: j.tanggal, status: j.status }))).reduce((m, a) => {
          const x = (m[a.alat_id] ??= { ...a, jadwal: 0, puncak: 0, tanggal: [] });
          if (a.status !== 'batal') { x.jadwal += 1; x.puncak = Math.max(x.puncak, a.jumlah_unit); x.tanggal.push(a.tanggal); }
          return m;
        }, {}));

        return (
          <>
            <Kepala judul={p.judul_project} kembali={['/project', 'Project']} sub={`${p.kode_project}, ${p.nama_jenis}`}>
              {milik && <Tombol ikon={Pencil} onClick={() => setModal({ jenis: 'project' })}>Ubah</Tombol>}
              {boleh(user, 'project.hapus') && p.tagihan.length === 0 && <Tombol ikon={Trash2} onClick={() => hapusProject(p)}>Hapus</Tombol>}
            </Kepala>

            <section className="panel mb-6 p-5">
              <PitaStatus status={p.status} />
              {p.status === 'batal' && <p className="mt-4"><Badge status="batal">Project dibatalkan</Badge></p>}
              {bisaStatus && p.status_berikutnya.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {p.status_berikutnya.map((s) => <Tombol key={s} jenis={s === 'batal' ? 'polos' : 'utama'} memuat={proses === s} disabled={!!proses} onClick={() => ubahStatus(s)}>{TOMBOL_STATUS[s]}</Tombol>)}
                  {p.status_berikutnya.includes('produksi') && <span className="text-redup">Produksi bisa dimulai setelah DP lunas.</span>}
                  {p.status_berikutnya.includes('selesai') && <span className="text-redup">Project bisa selesai setelah semua tagihan lunas.</span>}
                </div>
              )}
            </section>

            <Angka className="mb-6" isi={[
              { label: 'Nilai project', nilai: rupiah(r.nilai_project) },
              { label: 'Total honor', nilai: rupiah(r.total_honor), ket: `${r.jumlah_crew} crew` },
              { label: 'Sewa lokasi', nilai: rupiah(r.total_sewa_lokasi), ket: `${r.jumlah_jadwal} jadwal` },
              { label: 'Estimasi margin', nilai: rupiah(r.estimasi_margin), ket: `${Math.round((r.estimasi_margin / r.nilai_project) * 100)}% dari nilai project`, bahaya: r.estimasi_margin < 0 },
            ]} />

            <Tab label="Bagian project" aktif={tab} onPilih={(k) => setCari({ tab: k }, { replace: true })}
              pilihan={[['info', 'Info'], ['crew', `Crew (${p.crew.length})`], ['jadwal', `Jadwal (${p.jadwal.length})`], ['alat', `Peralatan (${alat.length})`], ['keuangan', 'Keuangan']]} />

            {tab === 'info' && (
              <Panel>
                <Rincian className="sm:grid-cols-2 lg:grid-cols-3" isi={[
                  ['Client', <Link key="c" className="tautan" to={`/client/${p.client_id}`}>{p.nama_client}</Link>], ['Perusahaan', p.perusahaan ?? 'Perorangan'], ['Kontak client', [p.telp_client, p.email_client].filter(Boolean).join(', ')],
                  ['Produser', p.nama_produser], ['Tanggal mulai', tgl(p.tgl_mulai)], ['Tanggal selesai', tgl(p.tgl_selesai)], ['Catatan', p.catatan],
                ]} />
              </Panel>
            )}
            {tab === 'crew' && (
              <Tabel rows={p.crew} urutAwal="nama_crew" idBaris={(c) => c.crew_id} kosong="Belum ada crew di project ini."
                aksi={milik && !tertutup && <Tombol jenis="utama" ikon={Plus} onClick={() => setModal({ jenis: 'crew' })}>Tambah crew</Tombol>}
                kolom={[
                  { kunci: 'nama_crew', label: 'Nama', isi: (c) => <Link className="tautan" to={`/crew/${c.crew_id}`}>{c.nama_crew}</Link> },
                  { kunci: 'peran', label: 'Peran' }, { kunci: 'nama_jabatan', label: 'Jabatan utama' },
                  { kunci: 'honor', label: 'Honor', kanan: true, isi: (c) => rupiah(c.honor) },
                  { kunci: 'status_bayar_honor', label: 'Pembayaran', isi: (c) => (c.status_bayar_honor ? <Badge warna="hijau">Dibayar {tgl(c.tgl_bayar_honor)}</Badge> : <Badge warna="abu">Belum dibayar</Badge>) },
                  ...(milik ? [{ kunci: 'aksi', label: '', kanan: true, isi: (c) => !c.status_bayar_honor && (
                    <div className="-my-1.5 flex justify-end"><TombolIkon ikon={Pencil} label={`Ubah ${c.nama_crew}`} onClick={() => setModal({ jenis: 'crew', data: c })} /><TombolIkon bahaya ikon={Trash2} label={`Keluarkan ${c.nama_crew}`} onClick={() => lepasCrew(c)} /></div>) }] : []),
                ]} />
            )}
            {tab === 'jadwal' && (
              <Tabel rows={p.jadwal} urutAwal="tanggal" idBaris={(j) => j.jadwal_id} kosong="Belum ada jadwal syuting."
                aksi={milik && !tertutup && <Tombol jenis="utama" ikon={Plus} onClick={() => setModal({ jenis: 'jadwal' })}>Tambah jadwal</Tombol>}
                kolom={[
                  { kunci: 'tanggal', label: 'Tanggal', kelas: 'whitespace-nowrap', isi: (j) => <button type="button" className="tautan" onClick={() => setModal({ jenis: 'detail', data: j.jadwal_id })}>{tgl(j.tanggal)}</button> },
                  { kunci: 'jam_mulai', label: 'Jam', kelas: 'whitespace-nowrap tabular-nums', isi: (j) => rentangJam(j.jam_mulai, j.jam_selesai) },
                  { kunci: 'nama_lokasi', label: 'Lokasi', isi: (j) => <>{j.nama_lokasi}<p className="text-[13px] text-redup">{j.kota}</p></> },
                  { kunci: 'keterangan', label: 'Keterangan', kelas: 'text-redup' },
                  { kunci: 'crew', label: 'Crew', kanan: true, isi: (j) => j.crew.length },
                  { kunci: 'status', label: 'Status', isi: (j) => <Badge status={j.status} /> },
                ]} />
            )}
            {tab === 'alat' && (
              <Tabel rows={alat} urutAwal="nama_alat" idBaris={(a) => a.alat_id} kosong="Belum ada alat yang dialokasikan. Alat ditambahkan lewat jadwal syuting."
                kolom={[
                  { kunci: 'kode_alat', label: 'Kode' }, { kunci: 'nama_alat', label: 'Nama alat' },
                  { kunci: 'puncak', label: 'Unit terbanyak per jadwal', kanan: true }, { kunci: 'jadwal', label: 'Dipakai di', kanan: true, isi: (a) => `${a.jadwal} jadwal` },
                  { kunci: 'tanggal', label: 'Tanggal pakai', kelas: 'text-redup', isi: (a) => a.tanggal.map(tgl).join(', ') || '-' },
                ]} />
            )}
            {tab === 'keuangan' && (
              <>
                <Angka className="mb-5" isi={[
                  { label: 'Nilai project', nilai: rupiah(r.nilai_project) }, { label: 'Total ditagih', nilai: rupiah(r.total_ditagih) },
                  { label: 'Total dibayar', nilai: rupiah(r.total_dibayar) }, { label: 'Sisa tagihan', nilai: rupiah(r.sisa_tagihan) },
                ]} />
                <Tabel rows={p.tagihan} urutAwal="tgl_terbit" idBaris={(t) => t.tagihan_id} kosong="Belum ada tagihan untuk project ini."
                  aksi={boleh(user, 'keuangan.tulis') && p.status !== 'batal' && r.nilai_project > r.total_ditagih && <Tombol jenis="utama" ikon={Plus} onClick={() => setModal({ jenis: 'tagihan' })}>Buat tagihan</Tombol>}
                  kolom={[
                    { kunci: 'no_invoice', label: 'No. invoice', kelas: 'whitespace-nowrap', isi: (t) => <Link className="tautan" to={`/tagihan/${t.tagihan_id}`}>{t.no_invoice}</Link> },
                    { kunci: 'tahap', label: 'Tahap', isi: (t) => TAHAP[t.tahap] }, { kunci: 'tgl_terbit', label: 'Terbit', isi: (t) => tgl(t.tgl_terbit) }, { kunci: 'jatuh_tempo', label: 'Jatuh tempo', isi: (t) => tgl(t.jatuh_tempo) },
                    { kunci: 'jumlah_tagihan', label: 'Jumlah', kanan: true, isi: (t) => rupiah(t.jumlah_tagihan) }, { kunci: 'sisa', label: 'Sisa', kanan: true, isi: (t) => rupiah(t.sisa) },
                    { kunci: 'status_efektif', label: 'Status', isi: (t) => <Badge status={t.status_efektif} /> },
                  ]} />
              </>
            )}

            {modal?.jenis === 'project' && <ProjectForm project={p} onTutup={tutup} onSelesai={api.muatUlang} />}
            {modal?.jenis === 'crew' && <CrewForm project={p} crew={modal.data} onTutup={tutup} onSelesai={api.muatUlang} />}
            {modal?.jenis === 'jadwal' && <JadwalForm awal={{ project_id: p.project_id }} onTutup={tutup} onSelesai={api.muatUlang} />}
            {modal?.jenis === 'detail' && <JadwalDetail id={modal.data} onTutup={tutup} onUbah={api.muatUlang} />}
            {modal?.jenis === 'tagihan' && <TagihanForm project={{ project_id: p.project_id, sisa: r.nilai_project - r.total_ditagih }} onTutup={tutup} onSelesai={api.muatUlang} />}
          </>
        );
      }}
    </Tunggu>
  );
}
