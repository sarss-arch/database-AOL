import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Trash2 } from 'lucide-react';
import { del, get, patch, post } from '../api/http';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { pemilikProject } from '../lib/akses';
import { jam, rentangJam, tglHari } from '../lib/format';
import { opsiDari, STATUS_JADWAL } from '../lib/konstanta';
import { useApi } from '../lib/useApi';
import { AlokasiAlat, AlokasiCrew } from './Alokasi';
import JadwalForm from './JadwalForm';
import Modal from './Modal';
import { Badge, Rincian, Tombol, Tunggu } from './ui';

export default function JadwalDetail({ id, onUbah, onTutup }) {
  const { user } = useAuth();
  const { sukses, gagal, konfirmasi } = useUmpan();
  const [ubah, setUbah] = useState(false);
  const [versi, setVersi] = useState(0);
  const api = useApi(() => get(`/schedules/${id}`), [id]);
  const j = api.data;
  const milik = pemilikProject(user, j);
  const bisaAlokasi = milik && j?.status !== 'batal';

  const jalankan = async (fn, pesan) => {
    try { await fn(); if (pesan) sukses(pesan); onUbah?.(); } catch (e) { gagal(e); }
    api.muatUlang(); setVersi((v) => v + 1);
  };
  const hapus = async () => {
    const ya = await konfirmasi({ judul: 'Hapus jadwal ini?', isi: 'Penugasan crew dan alokasi alat di jadwal ini ikut terhapus. Kalau syuting hanya dibatalkan, ubah statusnya menjadi Batal.', tombol: 'Hapus', bahaya: true });
    if (!ya) return;
    try { await del(`/schedules/${id}`); sukses('Jadwal dihapus'); onUbah?.(); onTutup(); } catch (e) { gagal(e); }
  };

  return (
    <Modal judul={j?.judul_project ?? 'Jadwal syuting'} onTutup={onTutup} lebar="max-w-2xl"
      kaki={milik && <><Tombol ikon={Trash2} onClick={hapus} className="mr-auto">Hapus</Tombol><Tombol ikon={Pencil} onClick={() => setUbah(true)}>Ubah jadwal</Tombol></>}>
      <Tunggu api={api}>
        {() => (
          <>
            <Rincian isi={[
              ['Waktu', `${tglHari(j.tanggal)}, ${rentangJam(j.jam_mulai, j.jam_selesai)}`],
              ['Lokasi', `${j.nama_lokasi}, ${j.kota}`],
              ['Project', <Link key="p" className="tautan" to={`/project/${j.project_id}`}>{j.kode_project}</Link>],
              ['Status', milik
                ? <select key="s" aria-label="Status jadwal" className="isian !h-9 !w-auto" value={j.status} onChange={(e) => { const s = e.target.value; jalankan(() => patch(`/schedules/${id}/status`, { status: s }), 'Status jadwal diperbarui'); }}>{opsiDari(STATUS_JADWAL).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                : <Badge key="s" status={j.status} />],
              j.keterangan && ['Keterangan', j.keterangan],
            ]} />
            <h3 className="mb-2 mt-6 font-semibold">Crew yang bertugas</h3>
            {bisaAlokasi ? (
              <AlokasiCrew projectId={j.project_id} waktu={j} dipilih={j.crew}
                onPilih={(c, call_time) => jalankan(() => post(`/schedules/${id}/crews`, { crew_id: c.crew_id, call_time }))}
                onLepas={(c) => jalankan(() => del(`/schedules/${id}/crews/${c.crew_id}`))} />
            ) : j.crew.length ? (
              <ul className="divide-y divide-garis rounded-lg border border-garis">
                {j.crew.map((c) => <li key={c.crew_id} className="flex justify-between gap-3 px-3 py-2"><span>{c.nama_crew}<span className="block text-[13px] text-redup">{c.peran ?? c.nama_jabatan}</span></span>{c.call_time && <span className="text-redup">Call time {jam(c.call_time)}</span>}</li>)}
              </ul>
            ) : <p className="text-redup">Belum ada crew yang ditugaskan.</p>}
            <h3 className="mb-2 mt-6 font-semibold">Peralatan</h3>
            {bisaAlokasi ? (
              <AlokasiAlat waktu={j} dipilih={j.peralatan} versi={versi}
                onPilih={(a) => jalankan(() => post(`/schedules/${id}/equipment`, { alat_id: a.alat_id, jumlah_unit: a.jumlah_unit }))}
                onLepas={(a) => jalankan(() => del(`/schedules/${id}/equipment/${a.alat_id}`))} />
            ) : j.peralatan.length ? (
              <ul className="divide-y divide-garis rounded-lg border border-garis">
                {j.peralatan.map((a) => <li key={a.alat_id} className="flex justify-between gap-3 px-3 py-2"><span>{a.nama_alat}</span><span className="text-redup">{a.jumlah_unit} unit</span></li>)}
              </ul>
            ) : <p className="text-redup">Belum ada alat yang dialokasikan.</p>}
          </>
        )}
      </Tunggu>
      {ubah && <JadwalForm jadwal={j} onTutup={() => setUbah(false)} onSelesai={() => { api.muatUlang(); setVersi((v) => v + 1); onUbah?.(); }} />}
    </Modal>
  );
}
