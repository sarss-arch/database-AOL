import { ALUR_PROJECT, labelStatus } from '../lib/konstanta';

/** Alur status project sebagai pita film, mengikuti motif di logo HOUSE. */
export default function PitaStatus({ status }) {
  const batal = status === 'batal';
  const posisi = ALUR_PROJECT.indexOf(status);
  const lubang = { backgroundImage: 'repeating-linear-gradient(90deg, rgb(var(--panel)) 0 10px, transparent 10px 20px)' };
  return (
    <div className="overflow-x-auto">
      <div className={`min-w-[640px] overflow-hidden rounded-xl bg-tegas/60 ${batal ? 'opacity-50' : ''}`}>
        <div className="mx-2 my-1.5 h-2" style={lubang} aria-hidden />
        <ol className="grid grid-cols-6 gap-1.5 px-1.5" aria-label="Alur status project">
          {ALUR_PROJECT.map((s, i) => {
            const kini = i === posisi;
            return (
              <li key={s} aria-current={kini ? 'step' : undefined}
                className={`rounded-lg px-3 py-3 text-[13px] font-medium ${kini ? 'bg-utama text-white' : i < posisi ? 'bg-[var(--badge-biru)] text-[var(--badge-biru-t)]' : 'bg-panel text-redup'}`}>
                {labelStatus(s)}
              </li>
            );
          })}
        </ol>
        <div className="mx-2 my-1.5 h-2" style={lubang} aria-hidden />
      </div>
    </div>
  );
}
