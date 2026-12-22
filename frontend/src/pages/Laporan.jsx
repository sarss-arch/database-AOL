import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import { get, post, unduh } from '../api/http';
import Tabel, { Rentang } from '../components/Tabel';
import { Badge, Kepala, Tombol, Tunggu } from '../components/ui';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { boleh } from '../lib/akses';
import { angka, bulan, hariIni, rupiah, tgl } from '../lib/format';
import { STATUS, TAHAP } from '../lib/konstanta';
import { useApi } from '../lib/useApi';

const UANG = /honor|nilai|sewa|margin$|ditagih|dibayar|sisa|total_bulan|kumulatif|pendapatan/;
const NAMA = { no_invoice: 'No. invoice', is_active: 'Status', margin_persen: 'Margin', persen_terpakai: 'Terpakai' };
const judulKolom = (k) => NAMA[k] ?? (k.charAt(0).toUpperCase() + k.slice(1)).replaceAll('_', ' ').replace(/^Nama /, '').replace(/^./, (c) => c.toUpperCase());

function isiSel(laporan, k, v) {
  if (v === null || v === undefined) return '-';
  if (k === 'is_active') return <Badge warna={v ? 'hijau' : 'abu'}>{v ? 'Aktif' : 'Nonaktif'}</Badge>;
  if (k === 'tahap') return TAHAP[v] ?? v;
  if (k === 'bulan') return bulan(v);
  if (/^status/.test(k) && STATUS[v]) return <Badge status={v} />;
  if (typeof v === 'number') {
    if (/persen/.test(k)) return `${angka(v)}%`;
    if (UANG.test(k) && !/^jumlah/.test(k)) return rupiah(v);
    // jumlah_tagihan berisi uang di laporan tagihan terlambat, tapi berisi banyaknya tagihan di laporan lain.
    if (k === 'jumlah_tagihan' && laporan === 'tagihan-terlambat') return rupiah(v);
    return k.endsWith('_id') || k.startsWith('jadwal_') ? v : angka(v);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return tgl(v);
  // Rentang waktu PostgreSQL: ["2026-12-12 09:00:00","2026-12-12 17:00:00")
  const r = /^\["?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}).*,"?\d{4}-\d{2}-\d{2} (\d{2}:\d{2})/.exec(v);
  return r ? `${tgl(r[1])}, ${r[2]}–${r[3]}` : v;
}

function Hasil({ laporan }) {
  const { user } = useAuth();
  const { sukses, gagal } = useUmpan();
  const [q, setQ] = useState({ from: '', to: '', tanggal: hariIni() });
  const [sibuk, setSibuk] = useState('');
  const perTanggal = laporan.nama === 'alat-hampir-habis';
  const tanpaFilter = laporan.filter === '-';
  const query = tanpaFilter ? {} : perTanggal ? { tanggal: q.tanggal } : { from: q.from, to: q.to };
  const api = useApi(() => get(`/reports/${laporan.nama}`, { query }), [laporan.nama, JSON.stringify(query)]);

  const ekspor = async () => {
    setSibuk('csv');
    try { await unduh(`/reports/${laporan.nama}/export`, query, `laporan-${laporan.nama}-${hariIni()}.csv`); } catch (e) { gagal(e); }
    setSibuk('');
  };
  const refresh = async () => {
    setSibuk('refresh');
    try { await post('/reports/refresh'); await api.muatUlang(); sukses('Data laporan pendapatan diperbarui'); } catch (e) { gagal(e); }
    setSibuk('');
  };
  const ubah = (k, v) => setQ((x) => ({ ...x, [k]: v }));

  return (
    <div className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {!tanpaFilter && (perTanggal
          ? <label className="flex items-center gap-2 text-redup">Tanggal<input type="date" className="isian !w-40" value={q.tanggal} onChange={(e) => ubah('tanggal', e.target.value)} /></label>
          : <Rentang nilai={q} onUbah={ubah} />)}
        <div className="ml-auto flex gap-2">
          {laporan.nama === 'pendapatan-per-jenis' && boleh(user, 'keuangan.tulis') && <Tombol ikon={RefreshCw} memuat={sibuk === 'refresh'} onClick={refresh}>Perbarui data</Tombol>}
          <Tombol jenis="utama" ikon={Download} memuat={sibuk === 'csv'} disabled={!api.data?.length} onClick={ekspor}>Unduh CSV</Tombol>
        </div>
      </div>
      <Tunggu api={api}>
        {(data) => {
          const kolom = (api.meta?.columns ?? Object.keys(data[0] ?? {})).map((k) => {
            const contoh = data.find((r) => r[k] !== null)?.[k];
            return { kunci: k, label: judulKolom(k), kanan: typeof contoh === 'number' && !/^jadwal_[ab]$/.test(k), kelas: /^(kode|project)_/.test(k) ? 'whitespace-nowrap' : '', isi: (r) => isiSel(laporan.nama, k, r[k]) };
          });
          return <Tabel key={laporan.nama} rows={data} kolom={kolom} kosong={laporan.nama === 'bentrok-crew' ? 'Tidak ada crew yang bentrok. Aturan di database bekerja.' : 'Tidak ada data untuk filter ini.'} />;
        }}
      </Tunggu>
    </div>
  );
}

export default function Laporan() {
  const { nama } = useParams();
  const pindah = useNavigate();
  const api = useApi(() => get('/reports'), []);
  return (
    <>
      <Kepala judul="Laporan" />
      <Tunggu api={api}>
        {(daftar) => {
          const aktif = daftar.find((l) => l.nama === nama) ?? daftar[0];
          return (
            <>
              <label className="mb-5 block font-medium">Jenis laporan
                <select className="isian mt-1.5 block max-w-2xl" value={aktif.nama} onChange={(e) => pindah(`/laporan/${e.target.value}`)}>
                  {daftar.map((l) => <option key={l.nama} value={l.nama}>{l.judul}</option>)}
                </select>
              </label>
              <Hasil key={aktif.nama} laporan={aktif} />
            </>
          );
        }}
      </Tunggu>
    </>
  );
}
