import { useCallback, useEffect, useRef, useState } from 'react';
import { getSemua } from '../api/http';

/** Jalankan fungsi async setiap deps berubah. Respons lama yang datang terlambat diabaikan. */
export function useApi(fn, deps = []) {
  const [state, setState] = useState({ data: null, meta: null, error: null, memuat: true });
  const urutan = useRef(0);
  const muat = useCallback(async () => {
    const n = ++urutan.current;
    setState((s) => ({ ...s, memuat: true, error: null }));
    try {
      const hasil = await fn();
      if (n === urutan.current) setState({ data: hasil?.data ?? hasil, meta: hasil?.meta ?? null, error: null, memuat: false });
    } catch (error) {
      if (n === urutan.current) setState((s) => ({ ...s, error, memuat: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { muat(); return () => { urutan.current++; }; }, [muat]);
  return { ...state, muatUlang: muat };
}

// Sumber isi dropdown. Data nonaktif tidak ditampilkan (PRD M3).
const SUMBER = {
  client: ['/clients', 'client_id', (r) => (r.perusahaan ? `${r.nama_client} (${r.perusahaan})` : r.nama_client), { is_active: true }],
  produser: ['/producers', 'produser_id', (r) => r.nama_produser, { is_active: true }],
  crew: ['/crews', 'crew_id', (r) => `${r.nama_crew} (${r.nama_jabatan})`, { is_active: true }],
  lokasi: ['/locations', 'lokasi_id', (r) => `${r.nama_lokasi}, ${r.kota}`, { is_active: true }],
  jabatan: ['/positions', 'jabatan_id', (r) => r.nama_jabatan],
  jenis: ['/project-types', 'jenis_id', (r) => r.nama_jenis],
  kategori: ['/equipment-categories', 'kategori_id', (r) => r.nama_kategori],
  project: ['/projects', 'project_id', (r) => `${r.kode_project} ${r.judul_project}`, { sort: 'kode_project', order: 'desc' }],
};

/** Opsi dropdown: [{ value, label, data }]. Kirim null untuk tidak memuat apa pun. */
export function useOpsi(nama, { filter, query } = {}) {
  const { data } = useApi(async () => {
    if (!nama) return [];
    const [path, id, label, q] = SUMBER[nama];
    return (await getSemua(path, { ...q, ...query })).map((r) => ({ value: r[id], label: label(r), data: r }));
  }, [nama]);
  const opsi = data ?? [];
  return filter ? opsi.filter((o) => filter(o.data)) : opsi;
}
