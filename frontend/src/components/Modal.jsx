import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

/** Dialog memakai <dialog> bawaan browser: fokus terkunci dan Esc menutup. */
export default function Modal({ judul, onTutup, kaki, lebar = 'max-w-xl', children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onTutup(); }}
      className={`m-auto max-h-[92dvh] w-[calc(100%-2rem)] ${lebar} overflow-hidden rounded-3xl border-0 bg-panel p-0 text-teks shadow-angkat backdrop:bg-[#0a1535]/50 open:flex open:flex-col`}>
      <div className="flex items-start justify-between gap-4 border-b border-garis px-6 py-4">
        <h2 id={id} className="text-lg font-semibold">{judul}</h2>
        <button type="button" onClick={onTutup} aria-label="Tutup" className="-mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-redup hover:bg-angkat hover:text-teks"><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
      {kaki && <div className="flex flex-wrap justify-end gap-2 border-t border-garis px-6 py-4">{kaki}</div>}
    </dialog>
  );
}
