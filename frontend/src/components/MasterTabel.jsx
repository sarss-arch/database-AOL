// Tabel + form tambah/ubah + nonaktifkan/hapus untuk semua data master (M3).
import { useState } from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { del, post, put } from '../api/http';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { boleh } from '../lib/akses';
import { ModalForm } from './Form';
import Tabel from './Tabel';
import { BadgeAktif, Tombol, TombolIkon } from './ui';

/**
 * cfg: { path, id, nama (kolom nama), satuan, kolom, fields, izin, cari, urut, aktif (punya is_active), filter, awal (nilai awal form), label(row) }
 */
export default function MasterTabel({ cfg, aksiBaris }) {
  const { user } = useAuth();
  const { sukses, gagal, konfirmasi } = useUmpan();
  const [form, setForm] = useState(null);
  const [versi, setVersi] = useState(0);
  const segarkan = () => setVersi((v) => v + 1);
  const bisaTulis = boleh(user, cfg.izin ?? 'master.tulis');
  const bisaHapus = boleh(user, 'master.hapus');

  const hapus = async (r) => {
    const ya = await konfirmasi(cfg.aktif
      ? { judul: `Nonaktifkan ${r[cfg.nama]}?`, isi: 'Data ini tidak lagi muncul di pilihan form, tapi tetap tampil di riwayat. Kamu bisa mengaktifkannya kembali.', tombol: 'Nonaktifkan', bahaya: true }
      : { judul: `Hapus ${r[cfg.nama]}?`, isi: 'Data dihapus permanen. Data yang masih dipakai tidak bisa dihapus.', tombol: 'Hapus', bahaya: true });
    if (!ya) return;
    try { await del(`${cfg.path}/${r[cfg.id]}`); sukses(cfg.aktif ? `${r[cfg.nama]} dinonaktifkan` : `${r[cfg.nama]} dihapus`); segarkan(); } catch (e) { gagal(e); }
  };
  const aktifkan = async (r) => {
    try { await put(`${cfg.path}/${r[cfg.id]}`, { is_active: true }); sukses(`${r[cfg.nama]} diaktifkan`); segarkan(); } catch (e) { gagal(e); }
  };

  const kolom = [
    ...cfg.kolom,
    ...(cfg.aktif ? [{ kunci: 'is_active', label: 'Status', isi: (r) => <BadgeAktif aktif={r.is_active} /> }] : []),
    ...(bisaTulis || aksiBaris ? [{
      kunci: 'aksi', label: '', kanan: true, isi: (r) => (
        <div className="-my-1.5 flex justify-end">
          {aksiBaris?.(r, segarkan)}
          {bisaTulis && <TombolIkon ikon={Pencil} label={`Ubah ${r[cfg.nama]}`} onClick={() => setForm(r)} />}
          {bisaTulis && cfg.aktif && !r.is_active && <TombolIkon ikon={Power} label={`Aktifkan ${r[cfg.nama]}`} onClick={() => aktifkan(r)} />}
          {bisaHapus && (!cfg.aktif || r.is_active) && <TombolIkon bahaya ikon={cfg.aktif ? Power : Trash2} label={`${cfg.aktif ? 'Nonaktifkan' : 'Hapus'} ${r[cfg.nama]}`} onClick={() => hapus(r)} />}
        </div>
      ),
    }] : []),
  ];

  return (
    <>
      <Tabel key={cfg.path} path={cfg.path} kolom={kolom} cari={cfg.cari} urutAwal={cfg.urut ?? cfg.nama} versi={versi} idBaris={(r) => r[cfg.id]}
        filter={[...(cfg.filter ?? []), ...(cfg.aktif ? [{ nama: 'is_active', label: 'Status', opsi: [{ value: 'true', label: 'Aktif' }, { value: 'false', label: 'Nonaktif' }] }] : [])]}
        kosong={`Belum ada data ${cfg.satuan}.`}
        aksi={bisaTulis && <Tombol jenis="utama" ikon={Plus} onClick={() => setForm(cfg.awal ?? {})}>Tambah {cfg.satuan}</Tombol>} />
      {form && (
        <ModalForm judul={form[cfg.id] ? `Ubah ${cfg.satuan}` : `Tambah ${cfg.satuan}`} fields={cfg.fields} awal={form} label={cfg.label?.(form)}
          simpan={(b) => (form[cfg.id] ? put(`${cfg.path}/${form[cfg.id]}`, b) : post(cfg.path, b))}
          pesan={form[cfg.id] ? 'Perubahan tersimpan' : `Data ${cfg.satuan} ditambahkan`}
          onSelesai={segarkan} onTutup={() => setForm(null)} />
      )}
    </>
  );
}
