import { useState } from 'react';
import { CircleCheck, Plus, Wrench } from 'lucide-react';
import { get, post, put } from '../api/http';
import { ModalForm } from '../components/Form';
import MasterTabel from '../components/MasterTabel';
import Modal from '../components/Modal';
import Tabel from '../components/Tabel';
import { Badge, Kepala, Tab, Tombol, TombolIkon, Tunggu } from '../components/ui';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { boleh } from '../lib/akses';
import { hariIni, rupiah, tgl } from '../lib/format';
import { KONDISI_ALAT, opsiDari } from '../lib/konstanta';
import { ALAT } from '../lib/master';
import { useApi, useOpsi } from '../lib/useApi';

const FIELD_MAINTENANCE = [
  { nama: 'tgl_mulai', label: 'Tanggal mulai', tipe: 'tanggal', wajib: true },
  { nama: 'tgl_selesai', label: 'Tanggal selesai', tipe: 'tanggal', petunjuk: 'Kosongkan kalau masih dikerjakan', cek: (v, x) => (v < x.tgl_mulai ? 'Tidak boleh sebelum tanggal mulai' : null) },
  { nama: 'deskripsi', label: 'Deskripsi', tipe: 'area', wajib: true, penuh: true },
  { nama: 'biaya', label: 'Biaya', tipe: 'uang', wajib: true, petunjuk: 'Isi 0 kalau belum ada biaya' },
];

function Maintenance({ alat, onUbah, onTutup }) {
  const { user } = useAuth();
  const { sukses, gagal } = useUmpan();
  const [form, setForm] = useState(false);
  const api = useApi(() => get(`/equipment/${alat.alat_id}/maintenance`), [alat.alat_id]);
  const bisa = boleh(user, 'master.tulis');
  const segarkan = () => { api.muatUlang(); onUbah(); };
  const selesai = async (m) => {
    // Maintenance yang dijadwalkan mulai nanti tidak bisa selesai sebelum mulai.
    const t = m.tgl_mulai > hariIni() ? m.tgl_mulai : hariIni();
    try { await put(`/equipment/${alat.alat_id}/maintenance/${m.maintenance_id}`, { tgl_selesai: t }); sukses(`Maintenance ${alat.nama_alat} selesai`); segarkan(); } catch (e) { gagal(e); }
  };
  return (
    <Modal judul={`Maintenance ${alat.nama_alat}`} onTutup={onTutup} lebar="max-w-2xl" kaki={bisa && <Tombol jenis="utama" ikon={Plus} onClick={() => setForm(true)}>Catat maintenance</Tombol>}>
      <Tunggu api={api}>
        {(data) => (data.length ? (
          <ul className="divide-y divide-garis">
            {data.map((m) => (
              <li key={m.maintenance_id} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0">
                <div className="min-w-0 flex-1"><p>{m.deskripsi}</p><p className="text-[13px] text-redup">{tgl(m.tgl_mulai)} {m.tgl_selesai ? `sampai ${tgl(m.tgl_selesai)}` : ', masih berjalan'}. Biaya {rupiah(m.biaya)}</p></div>
                {!m.tgl_selesai && (bisa ? <Tombol kecil ikon={CircleCheck} onClick={() => selesai(m)}>Tandai selesai</Tombol> : <Badge status="maintenance" />)}
              </li>
            ))}
          </ul>
        ) : <p className="text-redup">Belum ada riwayat maintenance.</p>)}
      </Tunggu>
      {form && <ModalForm judul="Catat maintenance" fields={FIELD_MAINTENANCE} awal={{ tgl_mulai: hariIni(), biaya: 0 }} simpan={(b) => post(`/equipment/${alat.alat_id}/maintenance`, b)} pesan="Maintenance tercatat" onSelesai={segarkan} onTutup={() => setForm(false)} />}
    </Modal>
  );
}

function Stok() {
  const [tanggal, setTanggal] = useState(hariIni());
  const kategori = useOpsi('kategori');
  const api = useApi(() => get('/equipment/inventory', { query: { tanggal: tanggal || hariIni() } }), [tanggal]);
  return (
    <>
      <label className="mb-4 flex w-fit items-center gap-3 font-medium">Stok pada tanggal
        <input type="date" className="isian !w-44" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
      </label>
      <Tunggu api={api}>
        {(data) => (
          <Tabel rows={data} urutAwal="nama_alat" cari="Cari kode, nama, merk" cariDi={['kode_alat', 'nama_alat', 'merk']} idBaris={(r) => r.alat_id}
            filter={[{ nama: 'nama_kategori', label: 'Kategori', opsi: kategori.map((k) => ({ value: k.label, label: k.label })) }, { nama: 'kondisi', label: 'Kondisi', opsi: opsiDari(KONDISI_ALAT) }]}
            kolom={[
              { kunci: 'kode_alat', label: 'Kode', kelas: 'whitespace-nowrap' },
              { kunci: 'nama_alat', label: 'Nama alat', isi: (r) => <>{r.nama_alat}<p className="text-[13px] text-redup">{r.merk}</p></> },
              { kunci: 'nama_kategori', label: 'Kategori' }, { kunci: 'kondisi', label: 'Kondisi', isi: (r) => <Badge status={r.kondisi} /> },
              { kunci: 'stok', label: 'Total', kanan: true }, { kunci: 'stok_terpakai', label: 'Terpakai', kanan: true },
              { kunci: 'stok_tersedia', label: 'Tersedia', kanan: true, isi: (r) => <span className={r.stok_tersedia ? 'font-semibold' : 'font-semibold text-bahaya'}>{r.stok_tersedia}</span> },
            ]} />
        )}
      </Tunggu>
    </>
  );
}

export default function Inventaris() {
  const [tab, setTab] = useState('stok');
  const [alat, setAlat] = useState(null);
  return (
    <>
      <Kepala judul="Inventaris" />
      <Tab label="Tampilan inventaris" aktif={tab} onPilih={setTab} pilihan={[['stok', 'Ketersediaan stok'], ['alat', 'Data alat dan maintenance']]} />
      {tab === 'stok' ? <Stok /> : <MasterTabel cfg={ALAT} aksiBaris={(r, segarkan) => <TombolIkon ikon={Wrench} label={`Maintenance ${r.nama_alat}`} onClick={() => setAlat({ ...r, segarkan })} />} />}
      {alat && <Maintenance alat={alat} onUbah={alat.segarkan} onTutup={() => setAlat(null)} />}
    </>
  );
}
