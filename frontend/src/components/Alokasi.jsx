// Pilih crew dan alat untuk satu jadwal, lengkap dengan info ketersediaan (F-18, F-19, F-24..F-26).
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { get } from '../api/http';
import { useApi } from '../lib/useApi';
import { jam, rentangJam } from '../lib/format';
import { Tombol, TombolIkon } from './ui';

export const waktuValid = (w) => !!(w.tanggal && w.jam_mulai && w.jam_selesai && w.jam_selesai > w.jam_mulai);
const kunciWaktu = (w) => `${w.tanggal}|${w.jam_mulai}|${w.jam_selesai}`;
const queryWaktu = (w) => ({ tanggal: w.tanggal, jam_mulai: jam(w.jam_mulai), jam_selesai: jam(w.jam_selesai) });

/** dipilih: [{ crew_id, call_time }]. onPilih(crew, call_time) juga dipakai untuk mengubah call time. */
export function AlokasiCrew({ projectId, waktu, dipilih, onPilih, onLepas }) {
  const siap = projectId && waktuValid(waktu);
  const api = useApi(async () => {
    if (!siap) return [];
    const { data } = await get(`/projects/${projectId}/crews`);
    return Promise.all(data.map(async (c) => {
      const cek = await get(`/crews/${c.crew_id}/availability`, { query: queryWaktu(waktu) });
      return { ...c, ...cek.data };
    }));
  }, [projectId, kunciWaktu(waktu)]);

  if (!siap) return <p className="text-redup">Pilih project, tanggal, dan jam dulu untuk melihat crew yang tersedia.</p>;
  if (!api.data) return <p className="text-redup">{api.error?.message ?? 'Memeriksa ketersediaan crew...'}</p>;
  if (!api.data.length) return <p className="text-redup">Project ini belum punya crew. Tambahkan dari halaman detail project.</p>;
  return (
    <ul className={`divide-y divide-garis rounded-lg border border-garis ${api.memuat ? 'opacity-50' : ''}`}>
      {api.data.map((c) => {
        const p = dipilih.find((x) => x.crew_id === c.crew_id);
        const b = c.jadwal_bentrok?.[0];
        const terkunci = !p && !c.tersedia;
        return (
          <li key={c.crew_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <label className={`flex min-w-0 flex-1 items-center gap-3 ${terkunci ? 'text-redup' : 'cursor-pointer'}`}>
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-aksen" checked={!!p} disabled={terkunci} onChange={(e) => (e.target.checked ? onPilih(c, null) : onLepas(c))} />
              <span className="min-w-0"><span className="block font-medium">{c.nama_crew}</span>
                <span className="block text-[13px] text-redup">{c.peran}{terkunci && b && `. Bertugas di ${b.judul_project}, ${rentangJam(b.jam_mulai, b.jam_selesai)}`}</span></span>
            </label>
            {p && (
              <label className="flex items-center gap-2 text-[13px] text-redup">Call time
                <input type="time" className="isian !h-8 !w-32" defaultValue={p.call_time ? jam(p.call_time) : ''} onBlur={(e) => { if (e.target.value !== (p.call_time ? jam(p.call_time) : '')) onPilih(c, e.target.value || null); }} />
              </label>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** dipilih: [{ alat_id, nama_alat, jumlah_unit }] */
export function AlokasiAlat({ waktu, dipilih, onPilih, onLepas, versi = 0 }) {
  const siap = waktuValid(waktu);
  const [alat, setAlat] = useState('');
  const [unit, setUnit] = useState(1);
  const api = useApi(() => (siap ? get('/equipment/inventory', { query: queryWaktu(waktu) }) : Promise.resolve([])), [kunciWaktu(waktu), versi]);
  const pilihan = (api.data ?? []).filter((a) => a.kondisi === 'baik' && !dipilih.some((d) => d.alat_id === a.alat_id));
  const kini = pilihan.find((a) => a.alat_id === Number(alat));
  const grup = Object.entries(Object.groupBy ? Object.groupBy(pilihan, (a) => a.nama_kategori) : { Peralatan: pilihan });

  if (!siap) return <p className="text-redup">Isi tanggal dan jam dulu untuk melihat stok yang tersedia.</p>;
  if (api.error) return <p className="text-bahaya">{api.error.message}</p>;
  return (
    <>
      {dipilih.length > 0 && (
        <ul className="mb-3 divide-y divide-garis rounded-lg border border-garis">
          {dipilih.map((d) => {
            const stok = api.data?.find((a) => a.alat_id === d.alat_id);
            return (
              <li key={d.alat_id} className="flex items-center gap-3 py-1 pl-3 pr-1">
                <span className="min-w-0 flex-1">{d.nama_alat}</span>
                <span className="tabular-nums text-redup">{d.jumlah_unit} unit{stok && ` dari ${stok.stok}`}</span>
                <TombolIkon bahaya ikon={Trash2} label={`Lepas ${d.nama_alat}`} onClick={() => onLepas(d)} />
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <select aria-label="Pilih alat" className="isian min-w-48 flex-1" value={alat} onChange={(e) => { setAlat(e.target.value); setUnit(1); }}>
          <option value="">{api.data ? 'Pilih alat' : 'Memuat stok...'}</option>
          {grup.map(([k, isi]) => (
            <optgroup key={k} label={k}>
              {isi.map((a) => <option key={a.alat_id} value={a.alat_id} disabled={a.stok_tersedia < 1}>{a.nama_alat} (tersedia {a.stok_tersedia} dari {a.stok})</option>)}
            </optgroup>
          ))}
        </select>
        <input type="number" aria-label="Jumlah unit" className="isian !w-20" min={1} max={kini?.stok_tersedia} value={unit} onChange={(e) => setUnit(e.target.value)} />
        <Tombol ikon={Plus} disabled={!kini || !(Number(unit) >= 1)} onClick={() => { onPilih({ alat_id: kini.alat_id, nama_alat: kini.nama_alat, jumlah_unit: Number(unit) }); setAlat(''); setUnit(1); }}>Tambah alat</Tombol>
      </div>
      {kini && Number(unit) > kini.stok_tersedia && <p className="mt-1 text-[13px] text-bahaya">Stok tersedia di jam ini hanya {kini.stok_tersedia} unit.</p>}
    </>
  );
}
