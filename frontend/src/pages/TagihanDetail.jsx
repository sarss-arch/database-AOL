import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { del, get } from '../api/http';
import Tabel from '../components/Tabel';
import { BayarForm, TagihanForm } from '../components/TagihanForm';
import { Angka, Badge, Kepala, Panel, Rincian, Tombol, TombolIkon, Tunggu } from '../components/ui';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { boleh } from '../lib/akses';
import { rupiah, tgl } from '../lib/format';
import { METODE, TAHAP } from '../lib/konstanta';
import { useApi } from '../lib/useApi';

export default function TagihanDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { sukses, gagal, konfirmasi } = useUmpan();
  const pindah = useNavigate();
  const [modal, setModal] = useState(null);
  const api = useApi(() => get(`/invoices/${id}`), [id]);
  const bisa = boleh(user, 'keuangan.tulis');

  const hapusTagihan = async (t) => {
    if (!await konfirmasi({ judul: `Hapus ${t.no_invoice}?`, isi: 'Tagihan dihapus permanen.', tombol: 'Hapus tagihan', bahaya: true })) return;
    try { await del(`/invoices/${id}`); sukses(`${t.no_invoice} dihapus`); pindah('/tagihan'); } catch (e) { gagal(e); }
  };
  const hapusBayar = async (b) => {
    if (!await konfirmasi({ judul: `Hapus pembayaran ${rupiah(b.jumlah)}?`, isi: 'Gunakan ini hanya untuk memperbaiki salah input. Status tagihan dihitung ulang.', tombol: 'Hapus pembayaran', bahaya: true })) return;
    try { await del(`/payments/${b.pembayaran_id}`); sukses('Pembayaran dihapus'); api.muatUlang(); } catch (e) { gagal(e); }
  };

  return (
    <Tunggu api={api}>
      {(t) => (
        <>
          <Kepala judul={t.no_invoice} kembali={['/tagihan', 'Tagihan']} sub={<Badge status={t.status_efektif} />}>
            {bisa && t.pembayaran.length === 0 && <Tombol ikon={Trash2} onClick={() => hapusTagihan(t)}>Hapus</Tombol>}
            {bisa && t.sisa > 0 && <Tombol ikon={Pencil} onClick={() => setModal('ubah')}>Ubah</Tombol>}
            <Tombol ikon={Printer} to={`/tagihan/${id}/cetak`}>Cetak invoice</Tombol>
            {bisa && t.sisa > 0 && <Tombol jenis="utama" ikon={Plus} onClick={() => setModal('bayar')}>Catat pembayaran</Tombol>}
          </Kepala>
          <Angka className="mb-6" isi={[
            { label: 'Jumlah tagihan', nilai: rupiah(t.jumlah_tagihan) }, { label: 'Sudah dibayar', nilai: rupiah(t.total_dibayar) },
            { label: 'Sisa', nilai: rupiah(t.sisa), ket: t.hari_terlambat ? `lewat jatuh tempo ${t.hari_terlambat} hari` : undefined, bahaya: !!t.hari_terlambat },
          ]} />
          <Panel className="mb-6">
            <Rincian className="sm:grid-cols-2 lg:grid-cols-3" isi={[
              ['Project', <Link key="p" className="tautan" to={`/project/${t.project_id}?tab=keuangan`}>{t.judul_project}</Link>], ['Client', t.nama_client], ['Tahap', TAHAP[t.tahap]],
              ['Tanggal terbit', tgl(t.tgl_terbit)], ['Jatuh tempo', tgl(t.jatuh_tempo)],
            ]} />
          </Panel>
          <h2 className="judul-bagian mb-3">Riwayat pembayaran</h2>
          <Tabel rows={t.pembayaran} urutAwal="tgl_bayar" idBaris={(b) => b.pembayaran_id} kosong="Belum ada pembayaran."
            kolom={[
              { kunci: 'tgl_bayar', label: 'Tanggal', isi: (b) => tgl(b.tgl_bayar) }, { kunci: 'metode', label: 'Metode', isi: (b) => METODE[b.metode] }, { kunci: 'bukti_ref', label: 'Nomor referensi' },
              { kunci: 'jumlah', label: 'Jumlah', kanan: true, isi: (b) => rupiah(b.jumlah) },
              ...(bisa ? [{ kunci: 'aksi', label: '', kanan: true, isi: (b) => <div className="-my-1.5"><TombolIkon bahaya ikon={Trash2} label="Hapus pembayaran" onClick={() => hapusBayar(b)} /></div> }] : []),
            ]} />
          {modal === 'ubah' && <TagihanForm tagihan={t} onTutup={() => setModal(null)} onSelesai={api.muatUlang} />}
          {modal === 'bayar' && <BayarForm tagihan={t} onTutup={() => setModal(null)} onSelesai={api.muatUlang} />}
        </>
      )}
    </Tunggu>
  );
}
