// Komponen kecil yang dipakai di semua halaman.
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { STATUS } from '../lib/konstanta';

const JENIS = {
  utama: 'bg-utama text-white shadow-[0_8px_18px_-6px_rgb(var(--utama)/.55)] hover:brightness-110',
  biasa: 'bg-angkat text-teks hover:bg-garis',
  langit: 'bg-langit text-[#0a2540] shadow-[0_8px_18px_-6px_rgb(var(--langit)/.6)] hover:brightness-105',
  polos: 'text-redup hover:bg-angkat hover:text-teks',
  bahaya: 'bg-[#c42b46] text-white hover:brightness-110',
};
export function Tombol({ jenis = 'biasa', kecil, ikon: Ikon, memuat, to, className = '', children, ...props }) {
  const kelas = `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${kecil ? 'h-8 px-3 text-[13px]' : 'h-10 px-4'} ${JENIS[jenis]} ${className}`;
  const isi = <>{memuat ? <Loader2 size={16} className="animate-spin" /> : Ikon && <Ikon size={16} aria-hidden />}{children}</>;
  if (to) return <Link to={to} className={kelas} {...props}>{isi}</Link>;
  return <button type="button" className={kelas} {...props} disabled={props.disabled || memuat}>{isi}</button>;
}

export function TombolIkon({ ikon: Ikon, label, bahaya, ...props }) {
  return (
    <button type="button" aria-label={label} title={label} {...props}
      className={`inline-grid h-9 w-9 place-items-center rounded-lg text-redup transition hover:bg-angkat disabled:opacity-40 ${bahaya ? 'hover:text-bahaya' : 'hover:text-teks'}`}>
      <Ikon size={17} />
    </button>
  );
}

const WARNA = {
  abu: 'bg-[var(--badge-abu)] text-[var(--badge-abu-t)]',
  biru: 'bg-[var(--badge-biru)] text-[var(--badge-biru-t)]',
  hijau: 'bg-[var(--badge-hijau)] text-[var(--badge-hijau-t)]',
  kuning: 'bg-[var(--badge-kuning)] text-[var(--badge-kuning-t)]',
  merah: 'bg-[var(--badge-merah)] text-[var(--badge-merah-t)]',
};
export function Badge({ status, warna, children }) {
  const [label, w] = STATUS[status] ?? [status, 'abu'];
  return <span className={`inline-flex items-center whitespace-nowrap rounded-lg px-2.5 py-1 text-[13px] font-medium ${WARNA[warna ?? w]}`}>{children ?? label}</span>;
}
export const BadgeAktif = ({ aktif }) => <Badge warna={aktif ? 'hijau' : 'abu'}>{aktif ? 'Aktif' : 'Nonaktif'}</Badge>;

/** Tempat di kartu putih atas (di bawah menu) yang diisi judul tiap halaman. Lihat Layout. */
export const Panggung = createContext(null);
export function DiPanggung({ children }) {
  const slot = useContext(Panggung);
  return slot ? createPortal(children, slot) : null;
}

export function Kepala(props) {
  return <DiPanggung><IsiKepala {...props} /></DiPanggung>;
}
function IsiKepala({ judul, sub, kembali, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        {kembali && <Link to={kembali[0]} className="mb-1.5 inline-block text-redup hover:text-teks">← {kembali[1]}</Link>}
        <h1 className="text-2xl font-semibold leading-tight">{judul}</h1>
        {sub && <div className="mt-1 text-redup">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ judul, aksi, className = '', children }) {
  return (
    <section className={`panel min-w-0 p-5 ${className}`}>
      {judul && <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="judul-bagian">{judul}</h2>{aksi}</div>}
      {children}
    </section>
  );
}

/** Deretan angka dalam satu panel: [{ label, nilai, ket, bahaya }] */
export function Angka({ isi, className = '' }) {
  return (
    <dl className={`panel grid grid-cols-2 overflow-hidden lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none ${className}`}>
      {isi.map((x) => (
        <div key={x.label} className="-ml-px -mt-px border-l border-t border-garis p-6">
          <dt className="text-redup">{x.label}</dt>
          <dd className={`mt-1 text-xl font-semibold tabular-nums xl:text-2xl ${x.bahaya ? 'text-bahaya' : ''}`}>{x.nilai}</dd>
          {x.ket && <dd className="mt-0.5 text-[13px] text-redup">{x.ket}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Daftar label dan isi. */
export function Rincian({ isi, className = 'sm:grid-cols-2' }) {
  return (
    <dl className={`grid gap-x-8 gap-y-4 ${className}`}>
      {isi.filter(Boolean).map(([label, nilai]) => (
        <div key={label} className="min-w-0"><dt className="text-[13px] text-redup">{label}</dt><dd className="mt-0.5 break-words">{nilai || '-'}</dd></div>
      ))}
    </dl>
  );
}

export function Tab({ pilihan, aktif, onPilih, label }) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-garis" role="tablist" aria-label={label}>
      {pilihan.map(([k, teks]) => (
        <button key={k} type="button" role="tab" aria-selected={aktif === k} onClick={() => onPilih(k)}
          className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 font-medium outline-offset-[-2px] ${aktif === k ? 'border-aksen text-teks' : 'border-transparent text-redup hover:text-teks'}`}>
          {teks}
        </button>
      ))}
    </div>
  );
}

export const Kosong = ({ children }) => <p className="py-8 text-center text-redup">{children}</p>;

/** Tampilan memuat / gagal untuk satu halaman atau panel. */
export function Tunggu({ api, children }) {
  if (api.data) return children(api.data);
  if (api.error) {
    return (
      <div className="py-12 text-center">
        <p className="mb-4">{api.error.message}</p>
        <Tombol onClick={api.muatUlang}>Coba lagi</Tombol>
      </div>
    );
  }
  return <div className="grid place-items-center py-16 text-redup"><Loader2 className="animate-spin" aria-label="Memuat" /></div>;
}
