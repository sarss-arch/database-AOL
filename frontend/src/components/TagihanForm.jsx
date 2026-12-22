import { post, put } from '../api/http';
import { hariIni, rupiah } from '../lib/format';
import { METODE, opsiDari, TAHAP } from '../lib/konstanta';
import { ModalForm } from './Form';

export function TagihanForm({ tagihan, project, onSelesai, onTutup }) {
  const fields = [
    ...(tagihan || project ? [] : [{ nama: 'project_id', label: 'Project', tipe: 'pilih', sumber: 'project', wajib: true, penuh: true }]),
    { nama: 'tahap', label: 'Tahap', tipe: 'pilih', opsi: opsiDari(TAHAP), wajib: true },
    { nama: 'jumlah_tagihan', label: 'Jumlah tagihan', tipe: 'uang', min: 1, wajib: true, petunjuk: project?.sisa !== undefined ? `Belum ditagih: ${rupiah(project.sisa)}` : undefined },
    { nama: 'tgl_terbit', label: 'Tanggal terbit', tipe: 'tanggal', wajib: true },
    { nama: 'jatuh_tempo', label: 'Jatuh tempo', tipe: 'tanggal', wajib: true, cek: (v, x) => (x.tgl_terbit && v < x.tgl_terbit ? 'Tidak boleh sebelum tanggal terbit' : null) },
  ];
  return (
    <ModalForm judul={tagihan ? `Ubah ${tagihan.no_invoice}` : 'Buat tagihan'} fields={fields} awal={tagihan ?? { tgl_terbit: hariIni() }}
      simpan={(b) => (tagihan ? put(`/invoices/${tagihan.tagihan_id}`, b) : post('/invoices', project ? { ...b, project_id: project.project_id } : b))}
      pesan={(t) => (tagihan ? 'Tagihan diperbarui' : `Tagihan ${t.no_invoice} dibuat`)} onSelesai={onSelesai} onTutup={onTutup} />
  );
}

export function BayarForm({ tagihan, onSelesai, onTutup }) {
  const fields = [
    { nama: 'tgl_bayar', label: 'Tanggal bayar', tipe: 'tanggal', wajib: true },
    { nama: 'jumlah', label: 'Jumlah', tipe: 'uang', min: 1, wajib: true, petunjuk: `Sisa tagihan ${rupiah(tagihan.sisa)}`, cek: (v) => (v > tagihan.sisa ? `Melebihi sisa tagihan ${rupiah(tagihan.sisa)}` : null) },
    { nama: 'metode', label: 'Metode', tipe: 'pilih', opsi: opsiDari(METODE), wajib: true },
    { nama: 'bukti_ref', label: 'Nomor referensi', maks: 100 },
  ];
  return (
    <ModalForm judul={`Catat pembayaran ${tagihan.no_invoice}`} fields={fields} awal={{ tgl_bayar: hariIni(), jumlah: tagihan.sisa, metode: 'transfer' }}
      simpan={(b) => post(`/invoices/${tagihan.tagihan_id}/payments`, b)} pesan={(t) => (t.sisa > 0 ? `Pembayaran tercatat. Sisa ${rupiah(t.sisa)}` : 'Pembayaran tercatat. Tagihan lunas')}
      tombol="Catat pembayaran" onSelesai={onSelesai} onTutup={onTutup} />
  );
}
