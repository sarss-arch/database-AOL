import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get, patch } from '../api/http';
import { ModalForm } from '../components/Form';
import Tabel, { Rentang } from '../components/Tabel';
import { Badge, Kepala, Tab, Tombol, Tunggu } from '../components/ui';
import { useUmpan } from '../context/Umpan';
import { bulan, hariIni, rupiah, tgl } from '../lib/format';
import { useApi } from '../lib/useApi';

const nama = (r) => <><Link className="tautan" to={`/crew/${r.crew_id}`}>{r.nama_crew}</Link><p className="text-[13px] text-redup">{r.nama_jabatan}</p></>;

function Rekap() {
  const [q, setQ] = useState({ from: '', to: '' });
  const api = useApi(() => get('/honors/summary', { query: q }), [q]);
  return (
    <>
      <div className="mb-4"><Rentang nilai={q} onUbah={(k, v) => setQ((x) => ({ ...x, [k]: v }))} /></div>
      <Tunggu api={api}>
        {(data) => <Tabel rows={data} cari="Cari nama crew" cariDi={['nama_crew']} urutAwal="bulan" arahAwal="desc" idBaris={(r) => `${r.crew_id}-${r.bulan}`} kosong="Tidak ada honor di rentang ini."
          kolom={[
            { kunci: 'bulan', label: 'Bulan', kelas: 'whitespace-nowrap', isi: (r) => bulan(r.bulan) }, { kunci: 'nama_crew', label: 'Crew', isi: nama }, { kunci: 'jumlah_project', label: 'Project', kanan: true },
            { kunci: 'total_honor', label: 'Total honor', kanan: true, isi: (r) => rupiah(r.total_honor) }, { kunci: 'sudah_dibayar', label: 'Sudah dibayar', kanan: true, isi: (r) => rupiah(r.sudah_dibayar) }, { kunci: 'belum_dibayar', label: 'Belum dibayar', kanan: true, isi: (r) => rupiah(r.belum_dibayar) },
          ]} />}
      </Tunggu>
      <p className="mt-3 text-[13px] text-redup">Bulan mengikuti tanggal bayar, atau tanggal selesai project kalau honor belum dibayar.</p>
    </>
  );
}

export default function Honor() {
  const { sukses, gagal, konfirmasi } = useUmpan();
  const [tab, setTab] = useState('daftar');
  const [bayar, setBayar] = useState(null);
  const [versi, setVersi] = useState(0);
  const segarkan = () => setVersi((v) => v + 1);
  const url = (r) => `/projects/${r.project_id}/crews/${r.crew_id}/pay`;
  const batalkan = async (r) => {
    if (!await konfirmasi({ judul: `Batalkan tanda bayar ${r.nama_crew}?`, isi: `Honor ${rupiah(r.honor)} untuk ${r.judul_project} kembali menjadi belum dibayar.`, tombol: 'Batalkan tanda bayar', bahaya: true })) return;
    try { await patch(url(r), { status_bayar_honor: false }); sukses('Honor kembali menjadi belum dibayar'); segarkan(); } catch (e) { gagal(e); }
  };
  return (
    <>
      <Kepala judul="Honor crew" />
      <Tab label="Tampilan honor" aktif={tab} onPilih={setTab} pilihan={[['daftar', 'Per project'], ['rekap', 'Rekap bulanan']]} />
      {tab === 'rekap' ? <Rekap /> : (
        <Tabel path="/honors" versi={versi} cari="Cari crew atau project" urutAwal="nama_crew" idBaris={(r) => `${r.project_id}-${r.crew_id}`} filterAwal={{ status_bayar_honor: 'false' }}
          filter={[{ nama: 'status_bayar_honor', label: 'Pembayaran', semua: 'Semua pembayaran', opsi: [{ value: 'false', label: 'Belum dibayar' }, { value: 'true', label: 'Sudah dibayar' }] }, { nama: 'project_id', label: 'Project', sumber: 'project' }]}
          kolom={[
            { kunci: 'nama_crew', label: 'Crew', urut: true, isi: nama },
            { kunci: 'kode_project', label: 'Project', urut: true, isi: (r) => <><Link className="tautan" to={`/project/${r.project_id}?tab=crew`}>{r.judul_project}</Link><p className="text-[13px] text-redup">{r.kode_project}</p></> },
            { kunci: 'peran', label: 'Peran' }, { kunci: 'status_project', label: 'Status project', isi: (r) => <Badge status={r.status_project} /> },
            { kunci: 'honor', label: 'Honor', urut: true, kanan: true, isi: (r) => rupiah(r.honor) },
            { kunci: 'aksi', label: 'Pembayaran', isi: (r) => (r.status_bayar_honor
              ? <button type="button" onClick={() => batalkan(r)} title="Batalkan tanda bayar"><Badge warna="hijau">Dibayar {tgl(r.tgl_bayar_honor)}</Badge></button>
              : <Tombol kecil onClick={() => setBayar(r)}>Tandai dibayar</Tombol>) },
          ]} />
      )}
      {bayar && <ModalForm judul={`Bayar honor ${bayar.nama_crew}`} fields={[{ nama: 'tgl_bayar_honor', label: 'Tanggal bayar', tipe: 'tanggal', wajib: true, penuh: true, petunjuk: `${rupiah(bayar.honor)} untuk ${bayar.judul_project}. Nominalnya tidak bisa diubah setelah dibayar.` }]}
        awal={{ tgl_bayar_honor: hariIni() }} simpan={(b) => patch(url(bayar), { status_bayar_honor: true, ...b })} pesan={`Honor ${bayar.nama_crew} ditandai dibayar`} tombol="Tandai dibayar" onSelesai={segarkan} onTutup={() => setBayar(null)} />}
    </>
  );
}
