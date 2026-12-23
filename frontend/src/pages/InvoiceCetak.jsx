import { useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { get } from '../api/http';
import logo from '../assets/logo-cetak.svg';
import { Tombol, Tunggu } from '../components/ui';
import { rupiah, tgl } from '../lib/format';
import { labelStatus, METODE, TAHAP } from '../lib/konstanta';
import { useApi } from '../lib/useApi';

const Baris = ({ label, nilai, tebal }) => <div className={`flex justify-between gap-8 py-1.5 ${tebal ? 'border-t-2 border-[#0c2036] pt-3 text-lg font-semibold' : ''}`}><span>{label}</span><span className="tabular-nums">{nilai}</span></div>;

/** Invoice siap cetak atau simpan sebagai PDF (F-32). */
export default function InvoiceCetak() {
  const { id } = useParams();
  const api = useApi(() => get(`/invoices/${id}/print`), [id]);
  return (
    <div className="mx-auto max-w-[820px] px-4 py-8 print:max-w-none print:p-0">
      <div className="mb-5 flex justify-between print:hidden">
        <Tombol to={`/tagihan/${id}`}>Kembali</Tombol>
        <Tombol jenis="utama" ikon={Printer} disabled={!api.data} onClick={() => window.print()}>Cetak atau simpan PDF</Tombol>
      </div>
      <Tunggu api={api}>
        {({ invoice: t, project: p }) => (
          <article className="rounded-lg bg-white p-8 text-[#0c2036] sm:p-12 print:rounded-none print:p-0">
            <header className="flex flex-wrap items-start justify-between gap-6 border-b border-[#c9d5e1] pb-6">
              <img src={logo} alt="SetLoka, Production House Management System" className="w-60" />
              <div className="text-right"><h1 className="text-2xl font-semibold">Invoice</h1><p className="mt-1 font-medium">{t.no_invoice}</p><p className="text-[#4a6078]">{labelStatus(t.status_efektif)}</p></div>
            </header>
            <div className="grid gap-6 py-6 sm:grid-cols-2 print:grid-cols-2">
              <div><p className="text-[#4a6078]">Ditagihkan kepada</p><p className="font-semibold">{p.perusahaan ?? p.nama_client}</p>{p.perusahaan && <p>{p.nama_client}</p>}<p>{p.alamat}</p><p>{[p.no_telp, p.email].filter(Boolean).join(', ')}</p></div>
              <dl className="grid grid-cols-2 content-start gap-y-1"><dt className="text-[#4a6078]">Tanggal terbit</dt><dd className="text-right">{tgl(t.tgl_terbit)}</dd><dt className="text-[#4a6078]">Jatuh tempo</dt><dd className="text-right">{tgl(t.jatuh_tempo)}</dd><dt className="text-[#4a6078]">Produser</dt><dd className="text-right">{p.nama_produser}</dd></dl>
            </div>
            <table className="w-full text-left">
              <thead><tr className="border-y border-[#c9d5e1] text-[#4a6078]"><th className="py-2 font-medium">Keterangan</th><th className="py-2 text-right font-medium">Jumlah</th></tr></thead>
              <tbody><tr className="border-b border-[#c9d5e1]"><td className="py-4"><p className="font-medium">Pembayaran {TAHAP[t.tahap]}</p><p className="text-[#4a6078]">{p.kode_project}, {p.judul_project}</p></td><td className="py-4 text-right align-top tabular-nums">{rupiah(t.jumlah_tagihan)}</td></tr></tbody>
            </table>
            <div className="ml-auto mt-4 max-w-sm">
              {t.pembayaran.map((b) => <Baris key={b.pembayaran_id} label={`Dibayar ${tgl(b.tgl_bayar)} (${METODE[b.metode]})`} nilai={`-${rupiah(b.jumlah)}`} />)}
              <Baris tebal label="Sisa tagihan" nilai={rupiah(t.sisa)} />
            </div>
          </article>
        )}
      </Tunggu>
    </div>
  );
}
