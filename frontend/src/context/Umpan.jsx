// Notifikasi toast dan dialog konfirmasi.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import Modal from '../components/Modal';
import { Tombol } from '../components/ui';

const Ctx = createContext(null);
export const useUmpan = () => useContext(Ctx);

export function UmpanProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [tanya, setTanya] = useState(null);
  const id = useRef(0);

  // Popover membuat toast tetap terlihat di atas dialog yang sedang terbuka.
  const wadah = useRef(null);
  useEffect(() => {
    const el = wadah.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length) el.showPopover();
  }, [toasts]);

  const tutup = useCallback((n) => setToasts((t) => t.filter((x) => x.id !== n)), []);
  const tampil = useCallback((jenis, teks) => {
    const n = ++id.current;
    setToasts((t) => [...t.slice(-3), { id: n, jenis, teks }]);
    setTimeout(() => tutup(n), jenis === 'gagal' ? 8000 : 4000);
  }, [tutup]);
  const sukses = useCallback((t) => tampil('sukses', t), [tampil]);
  const gagal = useCallback((e) => tampil('gagal', e?.message ?? String(e)), [tampil]);

  /** const ya = await konfirmasi({ judul, isi, tombol, bahaya }) */
  const konfirmasi = useCallback((opsi) => new Promise((selesai) => { setTanya({ ...opsi, selesai }); }), []);
  const jawab = (ya) => { tanya.selesai(ya); setTanya(null); };

  const nilai = useMemo(() => ({ sukses, gagal, konfirmasi }), [sukses, gagal, konfirmasi]);
  return (
    <Ctx.Provider value={nilai}>
      {children}
      {tanya && (
        <Modal judul={tanya.judul} onTutup={() => jawab(false)} lebar="max-w-md"
          kaki={<><Tombol onClick={() => jawab(false)}>Kembali</Tombol>
            <Tombol jenis={tanya.bahaya ? 'bahaya' : 'utama'} onClick={() => jawab(true)}>{tanya.tombol}</Tombol></>}>
          <p className="text-redup">{tanya.isi}</p>
        </Modal>
      )}
      <div ref={wadah} popover="manual" className="fixed inset-[1rem_1rem_auto_auto] m-0 w-[min(24rem,calc(100vw-2rem))] border-0 bg-transparent p-0 text-teks print:hidden" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast mb-2 flex items-start gap-3 rounded-2xl border border-garis bg-panel p-3.5 shadow-angkat">
            {t.jenis === 'sukses' ? <CircleCheck size={20} className="mt-0.5 shrink-0 text-baik" /> : <CircleAlert size={20} className="mt-0.5 shrink-0 text-bahaya" />}
            <p className="min-w-0 flex-1 break-words">{t.teks}</p>
            <button onClick={() => tutup(t.id)} aria-label="Tutup notifikasi" className="text-redup hover:text-teks"><X size={18} /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
