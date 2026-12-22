import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { bulan, keDate, keYmd, rupiah, rupiahRingkas } from '../lib/format';

const TEKS = { fill: 'rgb(var(--redup))', fontSize: 13, fontFamily: 'Poppins' };
const BIRU = 'var(--g1)';

function Kotak({ active, payload, judul, isi }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return <div className="rounded-xl border border-garis bg-panel px-3 py-2 shadow-angkat"><p className="text-redup">{judul(d)}</p><p className="font-semibold">{isi(d)}</p></div>;
}

/** 12 bulan terakhir; bulan tanpa pembayaran tetap tampil sebagai 0. */
export function GrafikPendapatan({ data }) {
  const kini = new Date();
  const isi = Array.from({ length: 12 }, (_, i) => {
    const b = keYmd(new Date(kini.getFullYear(), kini.getMonth() - 11 + i, 1));
    return { bulan: b, total: data.find((d) => d.bulan === b)?.total ?? 0 };
  });
  return (
    <div role="img" aria-label={`Pendapatan 12 bulan terakhir. ${isi.map((d) => `${bulan(d.bulan)} ${rupiah(d.total)}`).join(', ')}`}>
      <ResponsiveContainer width="100%" height={270}>
        <BarChart data={isi} margin={{ top: 8, right: 0, left: 8, bottom: 0 }} accessibilityLayer={false}>
          <CartesianGrid vertical={false} stroke="rgb(var(--garis))" />
          <XAxis dataKey="bulan" tickFormatter={(b) => (keDate(b).getMonth() === 0 ? bulan(b, true) : bulan(b).slice(0, 3))} tick={TEKS} axisLine={{ stroke: 'rgb(var(--garis))' }} tickLine={false} interval={0} />
          <YAxis tickFormatter={(v) => (v ? rupiahRingkas(v) : '0')} tick={TEKS} axisLine={false} tickLine={false} width={72} />
          <Tooltip cursor={{ fill: 'rgb(var(--angkat))' }} content={<Kotak judul={(d) => bulan(d.bulan)} isi={(d) => rupiah(d.total)} />} />
          <Bar dataKey="total" fill={BIRU} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

// Warna mengikuti jenis project (urut abjad), bukan urutan jumlahnya.
const MAKS = 6;
const titik = (sudut, r) => [100 + r * Math.sin(sudut), 100 - r * Math.cos(sudut)];
function busur(a, b, r) {
  const [x1, y1] = titik(a, r);
  const [x2, y2] = titik(b, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${x2} ${y2}`;
}

/** Donat project per jenis beserta daftar persentasenya. */
export function DonatJenis({ data }) {
  const urut = data.filter((d) => d.jumlah_project > 0).sort((a, b) => a.nama_jenis.localeCompare(b.nama_jenis));
  const isi = urut.length > MAKS
    ? [...urut.slice(0, MAKS - 1), { nama_jenis: 'Lainnya', jumlah_project: urut.slice(MAKS - 1).reduce((s, d) => s + d.jumlah_project, 0) }]
    : urut;
  const total = isi.reduce((s, d) => s + d.jumlah_project, 0);
  const terbanyak = isi.reduce((m, d, i) => (d.jumlah_project > isi[m].jumlah_project ? i : m), 0);
  const [sorot, setSorot] = useState(null);
  if (!total) return <p className="text-redup">Belum ada project.</p>;
  const kini = isi[sorot ?? terbanyak];
  const persen = (d) => Math.round((d.jumlah_project / total) * 100);
  let awal = 0;
  return (
    <div className="flex flex-1 flex-wrap items-center justify-center gap-x-12 gap-y-6">
      <div className="relative w-52 shrink-0">
        <svg viewBox="0 0 200 200" className="drop-shadow-[0_10px_18px_rgb(var(--utama)/.18)]" aria-hidden>
          <circle cx="100" cy="100" r="98" fill="rgb(var(--panel))" />
          {isi.map((d, i) => {
            const a = awal + 0.02;
            awal += (d.jumlah_project / total) * Math.PI * 2;
            return <path key={d.nama_jenis} d={busur(a, Math.max(a + 0.01, Math.min(awal - 0.02, a + Math.PI * 2 - 0.05)), 88)} fill="none" stroke={`var(--g${i})`} strokeWidth={i === sorot ? 15 : 11} onPointerEnter={() => setSorot(i)} onPointerLeave={() => setSorot(null)} />;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-12 text-center">
          <p className="text-4xl font-semibold tabular-nums">{persen(kini)}<span className="text-xl text-redup">%</span></p>
          <p className="text-[13px] leading-tight text-redup">{kini.nama_jenis}</p>
        </div>
      </div>
      <ul className="min-w-52 flex-1 space-y-1 sm:max-w-64">
        {isi.map((d, i) => (
          <li key={d.nama_jenis} onPointerEnter={() => setSorot(i)} onPointerLeave={() => setSorot(null)} className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${i === sorot ? 'bg-angkat' : ''}`}>
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: `var(--g${i})` }} aria-hidden />
            <span className="flex-1">{d.nama_jenis}</span>
            <span className="tabular-nums text-redup">{d.jumlah_project}</span>
            <span className="w-10 text-right font-semibold tabular-nums">{persen(d)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
