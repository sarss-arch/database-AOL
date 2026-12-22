import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Boxes, CalendarDays, ChevronRight, Clapperboard, Plus } from 'lucide-react';
import { get, getSemua } from '../api/http';
import CallSheet from '../components/CallSheet';
import Gelombang from '../components/Gelombang';
import { DonatJenis, GrafikPendapatan } from '../components/Grafik';
import JadwalDetail from '../components/JadwalDetail';
import JadwalForm from '../components/JadwalForm';
import ProjectForm from '../components/ProjectForm';
import { TagihanForm } from '../components/TagihanForm';
import { Badge, DiPanggung, Panel, Tombol, Tunggu } from '../components/ui';
import { useAuth } from '../context/Auth';
import { boleh } from '../lib/akses';
import { bulan, hariIni, rupiah, rupiahRingkas, tgl } from '../lib/format';
import { labelStatus, METODE, TAHAP } from '../lib/konstanta';
import { useApi } from '../lib/useApi';

const Lainnya = ({ to, children = 'Semua' }) => <Link to={to} className="inline-flex items-center gap-1 text-redup hover:text-teks">{children}<ChevronRight size={15} aria-hidden /></Link>;
const JudulBagian = ({ judul, to }) => <div className="mb-4 flex items-center justify-between"><h2 className="judul-bagian">{judul}</h2>{to && <Lainnya to={to} />}</div>;

function AngkaKecil({ ikon: Ikon, langit, nilai, label }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${langit ? 'bg-langit/20' : 'bg-aksen/15 text-aksen'}`}><Ikon size={18} aria-hidden /></span>
      <div><p className="text-base font-semibold tabular-nums">{nilai}</p><p className="text-[13px] text-redup">{label}</p></div>
    </div>
  );
}

function Utama({ data: { kartu: k, grafik }, keuangan, onForm }) {
  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="xl:border-r xl:border-garis xl:pr-10">
        <h2 className="judul-bagian">{keuangan ? 'Pendapatan bulan ini' : 'Project saya'}</h2>
        <p className="mt-3 text-4xl font-semibold tabular-nums">{keuangan ? rupiah(k.pendapatan_bulan_ini) : k.project_saya}</p>
        <p className="mt-1 text-redup">{keuangan ? `${bulan(hariIni())}, ` : 'belum selesai, '}{keuangan ? `${k.project_aktif} project aktif` : `dari ${k.project_aktif} project aktif di tim`}</p>
        <div className="my-6 flex flex-wrap gap-x-8 gap-y-4">
          {keuangan ? (
            <><AngkaKecil langit ikon={ArrowDown} nilai={rupiah(k.total_piutang)} label="Total piutang" /><AngkaKecil ikon={ArrowUp} nilai={rupiah(k.honor_belum_dibayar)} label="Honor belum dibayar" /></>
          ) : (
            <><AngkaKecil langit ikon={CalendarDays} nilai={k.jadwal_7_hari} label="Syuting 7 hari ke depan" /><AngkaKecil ikon={Boxes} nilai={k.alat_tidak_siap} label="Alat tidak siap" /></>
          )}
        </div>
        <Aksi onForm={onForm} />
      </section>
      <section>
        <h2 className="judul-bagian mb-4">Project per jenis</h2>
        <DonatJenis data={grafik.project_per_jenis} />
      </section>
    </div>
  );
}

function Aksi({ onForm }) {
  const { user } = useAuth();
  return (
    <div className="flex flex-wrap gap-3">
      {boleh(user, 'project.buat')
        ? <><Tombol jenis="langit" ikon={Plus} onClick={() => onForm('project')}>Tambah project</Tombol><Tombol jenis="utama" ikon={Plus} onClick={() => onForm('jadwal')}>Tambah jadwal</Tombol></>
        : <><Tombol jenis="langit" to="/honor">Bayar honor</Tombol><Tombol jenis="utama" ikon={Plus} onClick={() => onForm('tagihan')}>Buat tagihan</Tombol></>}
    </div>
  );
}

const PRIORITAS = ['produksi', 'pra_produksi', 'pasca_produksi', 'konfirmasi'];
function KartuProject({ versi }) {
  const { user } = useAuth();
  const produser = user.peran === 'produser';
  const api = useApi(() => getSemua('/projects', { sort: 'tgl_mulai', order: 'asc', ...(produser ? { mine: true } : {}) }), [versi]);
  return (
    <section>
      <JudulBagian judul={produser ? 'Project saya' : 'Project berjalan'} to="/project" />
      <Tunggu api={api}>
        {(data) => {
          const isi = data.filter((p) => PRIORITAS.includes(p.status)).sort((a, b) => PRIORITAS.indexOf(a.status) - PRIORITAS.indexOf(b.status)).slice(0, 4);
          if (!isi.length) return <Panel><p className="text-redup">Belum ada project yang berjalan.</p></Panel>;
          return (
            <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
              {isi.map((p, i) => (
                <Link key={p.project_id} to={`/project/${p.project_id}`} className={`kartu-${i} relative isolate flex min-h-60 flex-col overflow-hidden rounded-[22px] p-5 text-white shadow-lembut transition hover:-translate-y-1`}>
                  <Gelombang />
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[#16285c]"><Clapperboard size={19} aria-hidden /></span>
                  <span className="mt-4 text-base font-medium leading-snug">{p.judul_project}</span>
                  <span className="mt-auto pt-4 text-lg font-semibold tabular-nums">{rupiahRingkas(p.nilai_project)}</span>
                  <span className="text-[13px]">{labelStatus(p.status)}</span>
                </Link>
              ))}
            </div>
          );
        }}
      </Tunggu>
    </section>
  );
}

function Peringatan({ data }) {
  const { tagihan_jatuh_tempo: tagihan = [], alat_stok_habis: habis, alat_tidak_siap: tidakSiap } = data;
  if (!tagihan.length && !habis.length && !tidakSiap.length) return <p className="text-redup">Tidak ada yang perlu ditindaklanjuti.</p>;
  const Baris = ({ to, judul, ket, kanan }) => (
    <li className="flex items-start justify-between gap-3 py-3">
      <div className="min-w-0"><Link to={to} className="font-medium hover:text-aksen">{judul}</Link><p className="text-[13px] text-redup">{ket}</p></div>{kanan}
    </li>
  );
  return (
    <ul className="-my-3 divide-y divide-garis">
      {tagihan.map((t) => (
        <Baris key={`t${t.tagihan_id}`} to={`/tagihan/${t.tagihan_id}`} judul={`${t.no_invoice}, sisa ${rupiahRingkas(t.sisa)}`} ket={`${TAHAP[t.tahap]} dari ${t.nama_client}`}
          kanan={t.hari_terlambat ? <Badge warna="merah">Lewat {t.hari_terlambat} hari</Badge> : <Badge warna="kuning">Tempo {tgl(t.jatuh_tempo).slice(0, -5)}</Badge>} />
      ))}
      {habis.map((a) => <Baris key={`h${a.alat_id}`} to="/inventaris" judul={a.nama_alat} ket={`Semua ${a.stok} unit terpakai pada ${tgl(a.tanggal)}`} kanan={<Badge warna="kuning">Stok habis</Badge>} />)}
      {tidakSiap.map((a) => <Baris key={`a${a.alat_id}`} to="/inventaris" judul={a.nama_alat} ket={a.kode_alat} kanan={<Badge status={a.kondisi} />} />)}
    </ul>
  );
}

function PembayaranTerakhir({ versi }) {
  const api = useApi(() => get('/payments', { query: { sort: 'tgl_bayar', order: 'desc', limit: 10 } }), [versi]);
  return (
    <section>
      <JudulBagian judul="Pembayaran terakhir" to="/tagihan" />
      <Tunggu api={api}>
        {(data) => (data.length ? (
          <ul className="space-y-3">
            {data.slice(0, 4).map((b) => (
              <li key={b.pembayaran_id} className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-panel text-aksen shadow-lembut"><ArrowDown size={18} aria-hidden /></span>
                <div className="min-w-0 flex-1"><Link to={`/tagihan/${b.tagihan_id}`} className="block truncate font-medium hover:text-aksen">{b.judul_project}</Link><p className="text-[13px] text-redup">{tgl(b.tgl_bayar)}, {METODE[b.metode]}</p></div>
                <span className="font-semibold tabular-nums text-aksen">+{rupiahRingkas(b.jumlah)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-redup">Belum ada pembayaran.</p>)}
      </Tunggu>
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [versi, setVersi] = useState(0);
  const api = useApi(() => get('/dashboard'), [versi]);
  const keuangan = boleh(user, 'keuangan.tulis');
  const segarkan = () => setVersi((v) => v + 1);
  return (
    <>
      <DiPanggung>
        <h1 className="sr-only">Dashboard</h1>
        <Tunggu api={api}>{(data) => <Utama data={data} keuangan={keuangan} onForm={setForm} />}</Tunggu>
      </DiPanggung>
      {api.data && (
        <div className="grid gap-x-8 gap-y-9 xl:grid-cols-3">
          <div className="min-w-0 space-y-9 xl:col-span-2">
            <KartuProject versi={versi} />
            <section>
              <JudulBagian judul="Syuting 7 hari ke depan" to="/jadwal" />
              <Panel>
                {api.data.jadwal_7_hari.length === 0 && <p className="mb-3 text-redup">Belum ada syuting terjadwal minggu ini.</p>}
                <CallSheet jadwal={api.data.jadwal_7_hari} onPilih={(j) => setDetail(j.jadwal_id)} />
              </Panel>
            </section>
          </div>
          <div className="min-w-0 space-y-9">
            <section><JudulBagian judul="Perlu perhatian" /><Panel><Peringatan data={api.data.peringatan} /></Panel></section>
            {keuangan && <PembayaranTerakhir versi={versi} />}
          </div>
          {keuangan && <section className="min-w-0 xl:col-span-3"><JudulBagian judul="Pendapatan per bulan" to="/laporan/pendapatan-bulanan" /><Panel><GrafikPendapatan data={api.data.grafik.pendapatan_bulanan} /></Panel></section>}
        </div>
      )}
      {detail && <JadwalDetail id={detail} onTutup={() => setDetail(null)} onUbah={segarkan} />}
      {form === 'jadwal' && <JadwalForm onTutup={() => setForm(null)} onSelesai={segarkan} />}
      {form === 'project' && <ProjectForm onTutup={() => setForm(null)} onSelesai={segarkan} />}
      {form === 'tagihan' && <TagihanForm onTutup={() => setForm(null)} onSelesai={segarkan} />}
    </>
  );
}
