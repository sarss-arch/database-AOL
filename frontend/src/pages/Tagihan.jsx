import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Tabel from '../components/Tabel';
import { BayarForm, TagihanForm } from '../components/TagihanForm';
import { Badge, Kepala, Tab, Tombol } from '../components/ui';
import { useAuth } from '../context/Auth';
import { boleh } from '../lib/akses';
import { rupiah, tgl } from '../lib/format';
import { METODE, opsiDari, STATUS_TAGIHAN, TAHAP } from '../lib/konstanta';

const invoice = (r) => <Link className="tautan" to={`/tagihan/${r.tagihan_id}`}>{r.no_invoice}</Link>;
const project = (r) => <>{r.judul_project}<p className="text-[13px] text-redup">{r.nama_client}</p></>;

export default function Tagihan() {
  const { user } = useAuth();
  const bisa = boleh(user, 'keuangan.tulis');
  const [tab, setTab] = useState('tagihan');
  const [form, setForm] = useState(false);
  const [bayar, setBayar] = useState(null);
  const [versi, setVersi] = useState(0);
  const segarkan = () => setVersi((v) => v + 1);
  return (
    <>
      <Kepala judul="Tagihan dan pembayaran">{bisa && <Tombol jenis="utama" ikon={Plus} onClick={() => setForm(true)}>Buat tagihan</Tombol>}</Kepala>
      <Tab label="Tampilan keuangan" aktif={tab} onPilih={setTab} pilihan={[['tagihan', 'Tagihan'], ['pembayaran', 'Pembayaran masuk']]} />
      {tab === 'tagihan' ? (
        <Tabel key="t" path="/invoices" versi={versi} cari="Cari invoice, project, client" urutAwal="tgl_terbit" arahAwal="desc" idBaris={(r) => r.tagihan_id}
          filter={[{ nama: 'status', label: 'Status', opsi: opsiDari(STATUS_TAGIHAN) }, { nama: 'tahap', label: 'Tahap', opsi: opsiDari(TAHAP) }]} rentang="Terbit"
          kolom={[
            { kunci: 'no_invoice', label: 'No. invoice', urut: true, kelas: 'whitespace-nowrap', isi: invoice }, { kunci: 'judul_project', label: 'Project', isi: project },
            { kunci: 'tahap', label: 'Tahap', isi: (r) => TAHAP[r.tahap] }, { kunci: 'jatuh_tempo', label: 'Jatuh tempo', urut: true, kelas: 'whitespace-nowrap', isi: (r) => <>{tgl(r.jatuh_tempo)}{r.hari_terlambat && <p className="text-[13px] text-bahaya">lewat {r.hari_terlambat} hari</p>}</> },
            { kunci: 'jumlah_tagihan', label: 'Jumlah', kanan: true, isi: (r) => rupiah(r.jumlah_tagihan) }, { kunci: 'sisa', label: 'Sisa', urut: true, kanan: true, isi: (r) => rupiah(r.sisa) },
            { kunci: 'status', label: 'Status', isi: (r) => <Badge status={r.status_efektif} /> },
            ...(bisa ? [{ kunci: 'aksi', label: '', kanan: true, isi: (r) => r.sisa > 0 && <Tombol kecil onClick={() => setBayar(r)}>Catat bayar</Tombol> }] : []),
          ]} />
      ) : (
        <Tabel key="p" path="/payments" cari="Cari invoice, project, referensi" urutAwal="tgl_bayar" arahAwal="desc" idBaris={(r) => r.pembayaran_id} filter={[{ nama: 'metode', label: 'Metode', opsi: opsiDari(METODE) }]} rentang="Dibayar"
          kolom={[
            { kunci: 'tgl_bayar', label: 'Tanggal', urut: true, kelas: 'whitespace-nowrap', isi: (r) => tgl(r.tgl_bayar) }, { kunci: 'no_invoice', label: 'No. invoice', urut: true, kelas: 'whitespace-nowrap', isi: invoice },
            { kunci: 'judul_project', label: 'Project', isi: project }, { kunci: 'tahap', label: 'Tahap', isi: (r) => TAHAP[r.tahap] }, { kunci: 'metode', label: 'Metode', isi: (r) => METODE[r.metode] },
            { kunci: 'bukti_ref', label: 'Referensi', kelas: 'text-redup' }, { kunci: 'jumlah', label: 'Jumlah', urut: true, kanan: true, isi: (r) => rupiah(r.jumlah) },
          ]} />
      )}
      {form && <TagihanForm onTutup={() => setForm(false)} onSelesai={segarkan} />}
      {bayar && <BayarForm tagihan={bayar} onTutup={() => setBayar(null)} onSelesai={segarkan} />}
    </>
  );
}
