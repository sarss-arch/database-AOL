// Tabel dengan pencarian, filter, urut, dan pagination (F-38, F-39).
// path: data dari backend per halaman. rows: data yang sudah ada di browser.
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from 'lucide-react';
import { get } from '../api/http';
import { useApi, useOpsi } from '../lib/useApi';
import { TombolIkon, Kosong, Tunggu } from './ui';

function Saringan({ f, nilai, onUbah }) {
  const dariSumber = useOpsi(f.sumber ?? null);
  return (
    <select aria-label={f.label} className="isian !w-auto max-w-44" value={nilai ?? ''} onChange={(e) => onUbah(e.target.value)}>
      <option value="">{f.semua ?? `Semua ${f.label.toLowerCase()}`}</option>
      {(f.opsi ?? dariSumber).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

const banding = (a, b) => (a === null || a === undefined ? 1 : b === null || b === undefined ? -1
  : typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'id', { numeric: true }));

/**
 * kolom: [{ kunci, label, urut, kanan, isi(row) }]  urut = true bila kolom boleh diurutkan
 * filter: [{ nama, label, opsi | sumber }]
 * rentang: label filter tanggal, mis. 'Terbit'
 */
/** Rentang tanggal, dikirim ke backend sebagai from dan to. */
export function Rentang({ label = 'Dari', nilai, onUbah }) {
  const isian = (k) => <input type="date" className="isian !w-36 !px-2" value={nilai[k] ?? ''} min={k === 'to' ? nilai.from || undefined : undefined} onChange={(e) => onUbah(k, e.target.value)} />;
  return (
    <div className="flex flex-wrap items-center gap-2 whitespace-nowrap text-redup">
      <label className="flex items-center gap-2">{label}{isian('from')}</label>
      <label className="flex items-center gap-2">sampai{isian('to')}</label>
    </div>
  );
}

export default function Tabel({ path, rows, kolom, cari, cariDi, filter = [], rentang, filterAwal = {}, query = {}, urutAwal, arahAwal = 'asc', idBaris, versi = 0, kosong = 'Belum ada data.', aksi }) {
  const [ketik, setKetik] = useState('');
  const [q, setQ] = useState({ search: '', sort: urutAwal, order: arahAwal, page: 1, limit: 10 });
  const [saring, setSaring] = useState(filterAwal);
  useEffect(() => {
    const t = setTimeout(() => setQ((x) => (x.search === ketik.trim() ? x : { ...x, search: ketik.trim(), page: 1 })), 300);
    return () => clearTimeout(t);
  }, [ketik]);

  const api = useApi(async () => {
    if (path) return get(path, { query: { ...query, ...saring, ...q } });
    let d = rows ?? [];
    if (q.search) d = d.filter((r) => (cariDi ?? kolom.map((k) => k.kunci)).some((k) => String(r[k] ?? '').toLowerCase().includes(q.search.toLowerCase())));
    for (const f of filter) if (saring[f.nama]) d = d.filter((r) => String(r[f.kolom ?? f.nama]) === saring[f.nama]);
    if (q.sort) d = [...d].sort((a, b) => banding(a[q.sort], b[q.sort]) * (q.order === 'desc' ? -1 : 1));
    return { data: d.slice((q.page - 1) * q.limit, q.page * q.limit), meta: { total: d.length } };
  }, [path, rows, q, saring, versi, JSON.stringify(query)]);

  // Kalau baris terakhir di halaman terakhir dihapus, mundur satu halaman.
  useEffect(() => {
    if (api.data && !api.data.length && q.page > 1 && !api.memuat) setQ((x) => ({ ...x, page: x.page - 1 }));
  }, [api.data, api.memuat, q.page]);

  const ubahSaring = (k, v) => { setSaring((s) => ({ ...s, [k]: v })); setQ((x) => ({ ...x, page: 1 })); };
  const total = api.meta?.total ?? 0;
  const akhir = Math.max(1, Math.ceil(total / q.limit));
  const urutkan = (k) => setQ((x) => ({ ...x, page: 1, sort: k, order: x.sort === k && x.order === 'asc' ? 'desc' : 'asc' }));
  const tersaring = q.search || Object.values(saring).some(Boolean);

  return (
    <div className="panel min-w-0 overflow-hidden">
      {(cari || filter.length > 0 || rentang || aksi) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-garis p-4">
          {cari && (
            <div className="relative min-w-52 flex-1 sm:max-w-64">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-redup" />
              <input type="search" aria-label={cari} placeholder={cari} className="isian !pl-9" value={ketik} onChange={(e) => setKetik(e.target.value)} />
            </div>
          )}
          {filter.map((f) => <Saringan key={f.nama} f={f} nilai={saring[f.nama]} onUbah={(v) => ubahSaring(f.nama, v)} />)}
          {rentang && <Rentang label={rentang} nilai={saring} onUbah={ubahSaring} />}
          {aksi && <div className="ml-auto flex gap-2">{aksi}</div>}
        </div>
      )}
      <Tunggu api={api}>
        {(data) => (data.length === 0 && !api.memuat ? <Kosong>{tersaring ? 'Tidak ada data yang cocok. Ubah kata kunci atau filter.' : kosong}</Kosong> : (
          <div className={`overflow-x-auto transition-opacity ${api.memuat ? 'opacity-50' : ''}`}>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-garis text-[13px] text-redup">
                  {kolom.map((k) => {
                    const aktif = q.sort === k.kunci;
                    const Ikon = !aktif ? ChevronsUpDown : q.order === 'asc' ? ArrowUp : ArrowDown;
                    return (
                      <th key={k.kunci} scope="col" aria-sort={aktif ? (q.order === 'asc' ? 'ascending' : 'descending') : undefined}
                        className={`whitespace-nowrap px-4 py-3 font-medium ${k.kanan ? 'text-right' : ''}`}>
                        {k.urut || (!path && k.label) ? (
                          <button type="button" onClick={() => urutkan(k.kunci)} className={`inline-flex items-center gap-1 hover:text-teks ${aktif ? 'text-teks' : ''}`}>{k.label}<Ikon size={13} /></button>
                        ) : k.label}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {data.map((r, i) => (
                  <tr key={idBaris ? idBaris(r) : i} className="border-b border-garis/60 last:border-0 hover:bg-angkat/50">
                    {kolom.map((k) => <td key={k.kunci} className={`px-4 py-3 ${k.kanan ? 'whitespace-nowrap text-right tabular-nums' : ''} ${/^(judul|nama)_/.test(k.kunci) ? 'min-w-40' : ''} ${k.kelas ?? ''}`}>{k.isi ? k.isi(r) : r[k.kunci] ?? '-'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Tunggu>
      {total > (path ? 0 : 10) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-garis px-4 py-2.5 text-redup">
          <label className="flex items-center gap-2">Baris per halaman
            <select className="isian !h-8 !w-auto !px-2" value={q.limit} onChange={(e) => setQ((x) => ({ ...x, limit: Number(e.target.value), page: 1 }))}>
              {[10, 25, 50].map((n) => <option key={n}>{n}</option>)}
            </select>
          </label>
          <div className="flex items-center gap-1">
            <span className="mr-2 tabular-nums">{(q.page - 1) * q.limit + 1}–{Math.min(q.page * q.limit, total)} dari {total}</span>
            <TombolIkon ikon={ChevronLeft} label="Halaman sebelumnya" disabled={q.page <= 1} onClick={() => setQ((x) => ({ ...x, page: x.page - 1 }))} />
            <TombolIkon ikon={ChevronRight} label="Halaman berikutnya" disabled={q.page >= akhir} onClick={() => setQ((x) => ({ ...x, page: x.page + 1 }))} />
          </div>
        </div>
      )}
    </div>
  );
}
