import { hariIni, jam, rentangJam, tambahHari, tglHari } from '../lib/format';
import { warnaProject } from '../lib/konstanta';

const MULAI = 5, SELESAI = 24;
const menit = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const persen = (m) => Math.min(100, Math.max(0, ((m - MULAI * 60) / ((SELESAI - MULAI) * 60)) * 100));

/** Susun jadwal yang jamnya beririsan ke lajur berbeda. */
function lajur(jadwal) {
  const akhir = [];
  return jadwal.map((j) => {
    let l = akhir.findIndex((a) => a <= menit(j.jam_mulai));
    if (l < 0) l = akhir.length;
    akhir[l] = menit(j.jam_selesai);
    return { ...j, l };
  });
}

/** Jadwal syuting beberapa hari ke depan dalam bentuk papan waktu per hari. */
export default function CallSheet({ jadwal, hari = 8, onPilih }) {
  const jamGaris = [6, 9, 12, 15, 18, 21];
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[620px]">
        <div className="relative ml-28 h-6 text-[13px] text-redup" aria-hidden>
          {jamGaris.map((h) => <span key={h} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${persen(h * 60)}%` }}>{String(h).padStart(2, '0')}.00</span>)}
        </div>
        {Array.from({ length: hari }, (_, i) => tambahHari(hariIni(), i)).map((t, i) => {
          const isi = lajur(jadwal.filter((j) => j.tanggal === t));
          const n = Math.max(1, ...isi.map((j) => j.l + 1));
          return (
            <div key={t} className="flex border-t border-garis/70">
              <div className={`w-28 shrink-0 py-3 ${isi.length ? 'font-medium' : 'text-redup'}`}>{i === 0 ? 'Hari ini' : tglHari(t)}</div>
              <div className="relative flex-1" style={{ height: isi.length ? n * 52 + 8 : 44 }}>
                {jamGaris.map((h) => <div key={h} className="absolute inset-y-0 w-px bg-garis/50" style={{ left: `${persen(h * 60)}%` }} aria-hidden />)}
                {isi.map((j) => {
                  const kiri = persen(menit(j.jam_mulai));
                  return (
                    <button key={j.jadwal_id} type="button" onClick={() => onPilih(j)}
                      title={`${j.judul_project}, ${j.nama_lokasi}, ${rentangJam(j.jam_mulai, j.jam_selesai)}`}
                      className={`absolute h-12 overflow-hidden rounded-xl px-3 text-left leading-tight text-white hover:brightness-125 ${j.status === 'ditunda' ? 'opacity-60' : ''}`}
                      style={{ left: `${kiri}%`, width: `${persen(menit(j.jam_selesai)) - kiri}%`, top: j.l * 52 + 6, background: warnaProject(j.kode_project) }}>
                      <span className="block truncate font-medium">{j.judul_project}{j.status === 'ditunda' && ' (ditunda)'}</span>
                      <span className="block truncate text-[13px] text-white/90">{jam(j.jam_mulai)} {j.nama_lokasi}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
