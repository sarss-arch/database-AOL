import { useState } from 'react';
import { Isian, periksa } from '../components/Form';
import Logo from '../components/Logo';
import TombolTema from '../components/TombolTema';
import Gelombang from '../components/Gelombang';
import { Tombol } from '../components/ui';
import { useAuth } from '../context/Auth';

const FIELDS = [
  { nama: 'email', label: 'Email', tipe: 'email', wajib: true, tanpaTanda: true },
  { nama: 'password', label: 'Password', tipe: 'sandi', wajib: true },
];

export default function Login() {
  const { masuk, pesan } = useAuth();
  const [isi, setIsi] = useState({ email: '', password: '' });
  const [salah, setSalah] = useState({});
  const [umum, setUmum] = useState('');
  const [memuat, setMemuat] = useState(false);

  const kirim = async (e) => {
    e.preventDefault();
    const s = periksa(FIELDS, isi);
    setSalah(s); setUmum('');
    if (Object.keys(s).length) return;
    setMemuat(true);
    try { await masuk(isi.email.trim(), isi.password); } catch (err) { setUmum(err.message); setMemuat(false); }
  };

  return (
    <main className="relative grid min-h-dvh place-items-center px-4 py-10">
      <TombolTema className="absolute right-4 top-4 bg-panel shadow-lembut" />
      <div className="grid w-full max-w-[980px] overflow-hidden rounded-[32px] bg-panel shadow-angkat md:grid-cols-2">
        <div className="kartu-1 relative isolate grid place-items-center overflow-hidden px-10 py-12 [--logo:#fff] md:py-40">
          <Gelombang />
          <h1 className="w-full max-w-[340px]"><Logo penuh className="w-full" /></h1>
        </div>
        <form onSubmit={kirim} noValidate className="self-center p-8 sm:p-12">
          <h2 className="mb-6 text-2xl font-semibold">Masuk</h2>
          {(umum || pesan) && <p role="alert" className="peringatan mb-4">{umum || pesan}</p>}
          <div className="grid gap-2">
            {FIELDS.map((f) => <Isian key={f.nama} field={f} nilai={isi[f.nama]} error={salah[f.nama]} onUbah={(v) => { setIsi((x) => ({ ...x, [f.nama]: v })); setSalah((x) => ({ ...x, [f.nama]: undefined })); }} />)}
          </div>
          <Tombol type="submit" jenis="utama" className="mt-3 h-11 w-full" memuat={memuat}>Masuk</Tombol>
        </form>
      </div>
    </main>
  );
}
