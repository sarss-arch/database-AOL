import { useState } from 'react';
import { Pencil, Plus, Power } from 'lucide-react';
import { del, post, put } from '../api/http';
import { ModalForm } from '../components/Form';
import Tabel from '../components/Tabel';
import { Badge, BadgeAktif, Kepala, Tombol, TombolIkon } from '../components/ui';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { opsiDari, PERAN } from '../lib/konstanta';

export default function Pengguna() {
  const { user } = useAuth();
  const { sukses, gagal, konfirmasi } = useUmpan();
  const [form, setForm] = useState(null);
  const [versi, setVersi] = useState(0);
  const segarkan = () => setVersi((v) => v + 1);

  const fields = (isi) => [
    { nama: 'email', label: 'Email', tipe: 'email', wajib: true, penuh: true },
    { nama: 'peran', label: 'Peran', tipe: 'pilih', opsi: opsiDari(PERAN), wajib: true },
    ...(isi.peran === 'produser' ? [{ nama: 'produser_id', label: 'Data produser', tipe: 'pilih', sumber: 'produser', wajib: true }] : []),
    { nama: 'password', label: form?.user_id ? 'Password baru' : 'Password', tipe: 'password', wajib: !form?.user_id, petunjuk: form?.user_id ? 'Kosongkan kalau tidak diganti' : 'Minimal 8 karakter' },
  ];
  const simpan = ({ password, ...b }) => {
    const body = { ...b, ...(password ? { password } : {}) };
    return form.user_id ? put(`/users/${form.user_id}`, body) : post('/users', body);
  };
  const ubahAktif = async (u) => {
    if (u.is_active && !await konfirmasi({ judul: `Nonaktifkan ${u.email}?`, isi: 'Akun ini tidak bisa masuk lagi sampai diaktifkan kembali.', tombol: 'Nonaktifkan', bahaya: true })) return;
    try {
      if (u.is_active) await del(`/users/${u.user_id}`); else await put(`/users/${u.user_id}`, { is_active: true });
      sukses(`${u.email} ${u.is_active ? 'dinonaktifkan' : 'diaktifkan'}`); segarkan();
    } catch (e) { gagal(e); }
  };

  return (
    <>
      <Kepala judul="Pengguna"><Tombol jenis="utama" ikon={Plus} onClick={() => setForm({})}>Tambah pengguna</Tombol></Kepala>
      <Tabel path="/users" versi={versi} cari="Cari email atau produser" urutAwal="email" idBaris={(u) => u.user_id}
        filter={[{ nama: 'peran', label: 'Peran', opsi: opsiDari(PERAN) }, { nama: 'is_active', label: 'Status', opsi: [{ value: 'true', label: 'Aktif' }, { value: 'false', label: 'Nonaktif' }] }]}
        kolom={[
          { kunci: 'email', label: 'Email', urut: true, kelas: 'font-medium' }, { kunci: 'peran', label: 'Peran', urut: true, isi: (u) => PERAN[u.peran] }, { kunci: 'nama_produser', label: 'Produser' },
          { kunci: 'is_active', label: 'Status', isi: (u) => <BadgeAktif aktif={u.is_active} /> },
          { kunci: 'aksi', label: '', kanan: true, isi: (u) => <div className="-my-1.5 flex justify-end"><TombolIkon ikon={Pencil} label={`Ubah ${u.email}`} onClick={() => setForm(u)} />{u.user_id !== user.user_id && <TombolIkon ikon={Power} bahaya={u.is_active} label={`${u.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${u.email}`} onClick={() => ubahAktif(u)} />}</div> },
        ]} />
      {form && <ModalForm judul={form.user_id ? 'Ubah pengguna' : 'Tambah pengguna'} fields={fields} awal={form} label={{ produser_id: form.nama_produser }} simpan={simpan} onSelesai={segarkan} onTutup={() => setForm(null)} pesan={form.user_id ? 'Akun diperbarui' : 'Akun ditambahkan'} />}
    </>
  );
}
