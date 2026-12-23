import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../context/Auth';
import { boleh } from '../lib/akses';
import { PERAN } from '../lib/konstanta';
import Logo from './Logo';
import TombolTema from './TombolTema';
import { Panggung } from './ui';

// [alamat, label, izin] atau [label grup, [isi grup]]
const MENU = [
  ['/dashboard', 'Dashboard'],
  ['/project', 'Project'],
  ['/jadwal', 'Jadwal'],
  ['/inventaris', 'Inventaris'],
  ['Keuangan', [['/tagihan', 'Tagihan'], ['/honor', 'Honor crew', 'honor.lihat'], ['/laporan', 'Laporan']]],
  ['Data', [['/client', 'Client'], ['/crew', 'Crew'], ['/data-master', 'Data master']]],
  ['Admin', [['/pengguna', 'Pengguna', 'admin'], ['/audit', 'Audit log', 'admin']]],
];

/** Tombol dengan daftar di bawahnya. Tertutup saat klik di luar, Esc, atau pindah halaman. */
function Turun({ label, tombol, kelasTombol, kanan, children }) {
  const [buka, setBuka] = useState(false);
  const ref = useRef(null);
  const { pathname } = useLocation();
  useEffect(() => setBuka(false), [pathname]);
  useEffect(() => {
    if (!buka) return undefined;
    const luar = (e) => { if (!ref.current.contains(e.target)) setBuka(false); };
    const esc = (e) => { if (e.key === 'Escape') setBuka(false); };
    document.addEventListener('pointerdown', luar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', luar); document.removeEventListener('keydown', esc); };
  }, [buka]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-expanded={buka} onClick={() => setBuka(!buka)} className={kelasTombol}>{tombol}</button>
      {buka && <div className={`absolute top-full z-40 mt-2 min-w-48 rounded-2xl border border-garis bg-panel p-2 shadow-angkat ${kanan ? 'right-0' : 'left-0'}`}>{children}</div>}
    </div>
  );
}

const itemDaftar = ({ isActive }) => `flex h-10 items-center rounded-xl px-3 font-medium ${isActive ? 'bg-angkat text-aksen' : 'text-redup hover:bg-angkat hover:text-teks'}`;
const itemAtas = (aktif) => `flex h-10 items-center gap-1 whitespace-nowrap rounded-xl px-3 font-medium ${aktif ? 'font-semibold text-aksen' : 'text-redup hover:text-teks'}`;

export default function Layout() {
  const { user, keluar } = useAuth();
  const { pathname } = useLocation();
  const [slot, setSlot] = useState(null);
  const [buka, setBuka] = useState(false);
  useEffect(() => { setBuka(false); window.scrollTo(0, 0); }, [pathname]);

  const boleh2 = ([, , izin]) => !izin || boleh(user, izin);
  const menu = MENU.map(([a, b, c]) => (Array.isArray(b) ? [a, b.filter(boleh2)] : [a, b, c])).filter(([, b]) => b.length);
  const nama = user.nama_produser ?? user.email;

  return (
    <Panggung.Provider value={slot}>
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-utama focus:px-4 focus:py-2 focus:text-white">Langsung ke isi</a>
      <div className="mx-auto max-w-[1400px] lg:px-6">
        <div className="relative z-30 rounded-b-[32px] bg-panel px-5 pb-7 shadow-lembut sm:px-10">
          <div className="flex h-20 items-center gap-4">
            <NavLink to="/dashboard" aria-label="SetLoka, ke dashboard"><Logo className="h-10" /></NavLink>
            <nav aria-label="Menu utama" className="ml-4 hidden flex-1 items-center border-l border-garis pl-4 lg:flex">
              {menu.map(([a, b]) => (Array.isArray(b) ? (
                <Turun key={a} kelasTombol={itemAtas(b.some(([to]) => pathname.startsWith(to)))} tombol={<>{a}<ChevronDown size={15} aria-hidden /></>}>
                  {b.map(([to, label]) => <NavLink key={to} to={to} className={itemDaftar}>{label}</NavLink>)}
                </Turun>
              ) : <NavLink key={a} to={a} className={({ isActive }) => itemAtas(isActive)}>{b}</NavLink>))}
            </nav>
            <div className="ml-auto flex items-center gap-1.5">
              <TombolTema />
              <Turun kanan label="Akun" kelasTombol="grid h-10 w-10 place-items-center rounded-xl bg-langit text-base font-semibold uppercase text-[#0a2540]" tombol={nama[0]}>
                <div className="max-w-64 px-3 pb-3 pt-1.5"><p className="truncate font-medium" title={user.email}>{nama}</p><p className="text-[13px] text-redup">{PERAN[user.peran]}</p></div>
                <button type="button" onClick={() => keluar()} className="flex h-10 w-full items-center gap-2 rounded-xl px-3 font-medium text-redup hover:bg-angkat hover:text-teks"><LogOut size={16} aria-hidden />Keluar</button>
              </Turun>
              <button type="button" onClick={() => setBuka(!buka)} aria-label={buka ? 'Tutup menu' : 'Buka menu'} aria-expanded={buka} className="grid h-10 w-10 place-items-center rounded-xl hover:bg-angkat lg:hidden">{buka ? <X size={21} /> : <Menu size={21} />}</button>
            </div>
          </div>
          {buka && (
            <nav aria-label="Menu utama" className="mb-6 grid grid-cols-2 gap-1 border-y border-garis py-4 sm:grid-cols-3 lg:hidden">
              {menu.flatMap(([a, b]) => (Array.isArray(b) ? b : [[a, b]])).map(([to, label]) => <NavLink key={to} to={to} className={itemDaftar}>{label}</NavLink>)}
            </nav>
          )}
          <div ref={setSlot} className="pt-3" />
        </div>
        <main id="isi" className="px-4 py-8 sm:px-10"><Outlet /></main>
      </div>
    </Panggung.Provider>
  );
}
