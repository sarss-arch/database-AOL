// Form berbasis konfigurasi field, dipakai semua form tambah/ubah.
import { useId, useState } from 'react';
import Modal from './Modal';
import { Tombol } from './ui';
import { useOpsi } from '../lib/useApi';
import { useUmpan } from '../context/Umpan';

/**
 * Satu isian. Properti field:
 *  nama, label, tipe ('teks' | 'email' | 'telp' | 'uang' | 'angka' | 'tanggal' | 'jam' | 'area' | 'pilih' | 'password'),
 *  wajib, opsi (array) atau sumber (nama di useOpsi), petunjuk, penuh (selebar form)
 */
export function Isian({ field, nilai, onUbah, error, labelSaatIni, disabled }) {
  const id = useId();
  const opsiSumber = useOpsi(field.sumber ?? null);
  const v = nilai ?? '';
  const umum = {
    id, disabled, className: `isian ${error ? '!border-bahaya' : ''}`, 'aria-invalid': !!error, 'aria-describedby': `${id}-ket`,
    'aria-required': !!field.wajib,
  };
  let input;
  if (field.tipe === 'pilih') {
    const opsi = field.opsi ?? opsiSumber;
    // Data nonaktif yang masih terpakai tetap ditampilkan saat mengubah.
    const hilang = v !== '' && !opsi.some((o) => String(o.value) === String(v));
    input = (
      <select {...umum} value={v} onChange={(e) => onUbah(e.target.value)}>
        <option value="">Pilih {field.label.toLowerCase()}</option>
        {hilang && <option value={v}>{labelSaatIni ?? 'Memuat...'}</option>}
        {opsi.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  } else if (field.tipe === 'area') {
    input = <textarea {...umum} rows={3} value={v} onChange={(e) => onUbah(e.target.value)} />;
  } else if (field.tipe === 'uang') {
    input = (
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-redup">Rp</span>
        <input {...umum} className={`${umum.className} !pl-9 tabular-nums`} inputMode="numeric" autoComplete="off"
          value={v === '' ? '' : Number(v).toLocaleString('id-ID')}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 12); onUbah(d === '' ? '' : Number(d)); }} />
      </div>
    );
  } else {
    const type = { email: 'email', telp: 'tel', angka: 'number', tanggal: 'date', jam: 'time', password: 'password', sandi: 'password' }[field.tipe] ?? 'text';
    input = <input {...umum} type={type} min={field.min} max={field.max} maxLength={field.maks} step={field.tipe === 'angka' ? 1 : undefined}
      autoComplete={{ password: 'new-password', sandi: 'current-password', email: 'email' }[field.tipe] ?? 'off'} value={v} onChange={(e) => onUbah(e.target.value)} />;
  }
  return (
    <div className={field.penuh ? 'sm:col-span-2' : ''}>
      <label htmlFor={id} className="mb-1.5 block font-medium">{field.label}{field.wajib && field.tipe !== 'sandi' && !field.tanpaTanda && <span className="text-aksen"> *</span>}</label>
      {input}
      <p id={`${id}-ket`} className={`mt-1 text-[13px] ${error ? 'text-bahaya' : 'text-redup'}`}>{error || field.petunjuk}</p>
    </div>
  );
}

/** Pemeriksaan awal di browser; backend dan database tetap memeriksa ulang. */
export function periksa(fields, isi) {
  const salah = {};
  for (const f of fields) {
    const v = typeof isi[f.nama] === 'string' ? isi[f.nama].trim() : isi[f.nama];
    const kosong = v === '' || v === null || v === undefined;
    if (kosong) { if (f.wajib) salah[f.nama] = `${f.label} wajib diisi`; continue; }
    if (f.tipe === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) salah[f.nama] = 'Format email tidak valid';
    if (f.tipe === 'telp' && !/^\+?[0-9]{8,15}$/.test(v)) salah[f.nama] = 'Isi 8 sampai 15 digit angka, boleh diawali +';
    if ((f.tipe === 'uang' || f.tipe === 'angka') && f.min !== undefined && Number(v) < f.min) salah[f.nama] = `${f.label} minimal ${f.min}`;
    if (f.tipe === 'password' && v.length < 8) salah[f.nama] = 'Password minimal 8 karakter';
    const lain = f.cek?.(v, isi);
    if (lain) salah[f.nama] = lain;
  }
  return salah;
}

/** Ubah nilai form menjadi body request: kosong -> null, pilihan ID dan angka -> number. */
export function keBody(fields, isi) {
  return Object.fromEntries(fields.map((f) => {
    let v = isi[f.nama];
    if (typeof v === 'string') v = v.trim();
    if (v === '' || v === undefined) v = null;
    if (v !== null && (['uang', 'angka'].includes(f.tipe) || f.nama.endsWith('_id'))) v = Number(v);
    return [f.nama, v];
  }));
}

/**
 * Modal form tambah/ubah.
 * simpan(body, isi) harus mengembalikan promise; error per field dari backend ditampilkan di isiannya.
 */
export function ModalForm({ judul, fields, awal = {}, label = {}, simpan, onSelesai, onTutup, tombol = 'Simpan', pesan, lebar, children }) {
  const { sukses } = useUmpan();
  const [isi, setIsi] = useState(awal);
  const [salah, setSalah] = useState({});
  const [umum, setUmum] = useState('');
  const [memuat, setMemuat] = useState(false);
  const daftar = typeof fields === 'function' ? fields(isi) : fields;
  const id = useId();

  const kirim = async (e) => {
    e.preventDefault();
    const s = periksa(daftar, isi);
    setSalah(s); setUmum('');
    if (Object.keys(s).length) return;
    setMemuat(true);
    try {
      const hasil = await simpan(keBody(daftar, isi), isi);
      sukses(typeof pesan === 'function' ? pesan(hasil) : pesan ?? 'Data tersimpan');
      onSelesai?.(hasil);
      onTutup();
    } catch (err) {
      const dikenal = Object.keys(err.fields ?? {}).some((k) => daftar.some((f) => f.nama === k));
      if (dikenal) setSalah(err.fields); else setUmum(err.message);
      setMemuat(false);
    }
  };

  return (
    <Modal judul={judul} onTutup={onTutup} lebar={lebar}
      kaki={<><Tombol onClick={onTutup}>Kembali</Tombol><Tombol jenis="utama" type="submit" form={id} memuat={memuat}>{tombol}</Tombol></>}>
      <form id={id} onSubmit={kirim} noValidate>
        {umum && <p role="alert" className="peringatan mb-4">{umum}</p>}
        <div className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
          {daftar.map((f) => (
            <Isian key={f.nama} field={f} nilai={isi[f.nama]} error={salah[f.nama]} labelSaatIni={label[f.nama]}
              onUbah={(v) => { setIsi((x) => ({ ...x, [f.nama]: v })); setSalah((x) => ({ ...x, [f.nama]: undefined })); }} />
          ))}
        </div>
        {typeof children === 'function' && children(isi, setIsi)}
      </form>
    </Modal>
  );
}
