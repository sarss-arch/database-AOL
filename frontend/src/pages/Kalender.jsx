import { useCallback, useState } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGrid from '@fullcalendar/daygrid';
import timeGrid from '@fullcalendar/timegrid';
import interaction from '@fullcalendar/interaction';
import id from '@fullcalendar/core/locales/id';
import { Plus } from 'lucide-react';
import { getSemua } from '../api/http';
import JadwalDetail from '../components/JadwalDetail';
import JadwalForm from '../components/JadwalForm';
import { Kepala, Tombol } from '../components/ui';
import { useAuth } from '../context/Auth';
import { boleh } from '../lib/akses';
import { jam, keYmd, tambahHari } from '../lib/format';
import { labelStatus, opsiDari, STATUS_JADWAL, warnaProject } from '../lib/konstanta';
import { useApi, useOpsi } from '../lib/useApi';

export default function Kalender() {
  const { user } = useAuth();
  const bisaTambah = boleh(user, 'project.buat');
  const [rentang, setRentang] = useState(null);
  const [saring, setSaring] = useState({});
  const [form, setForm] = useState(null);
  const [detail, setDetail] = useState(null);
  const project = useOpsi('project');
  const lokasi = useOpsi('lokasi');
  const api = useApi(() => (rentang ? getSemua('/schedules', { ...rentang, ...saring }) : Promise.resolve([])), [rentang, saring]);

  const pindahRentang = useCallback((x) => {
    const r = { from: keYmd(x.start), to: tambahHari(keYmd(x.end), -1) };
    setRentang((lama) => (lama?.from === r.from && lama?.to === r.to ? lama : r));
  }, []);

  const acara = (api.data ?? []).map((j) => ({
    id: String(j.jadwal_id), title: j.judul_project, start: `${j.tanggal}T${j.jam_mulai}`, end: `${j.tanggal}T${j.jam_selesai}`,
    backgroundColor: warnaProject(j.kode_project), textColor: '#fff', extendedProps: j,
  }));
  const pilih = (nama, label, opsi) => (
    <select aria-label={label} className="isian !w-auto max-w-60" value={saring[nama] ?? ''} onChange={(e) => setSaring((s) => ({ ...s, [nama]: e.target.value }))}>
      <option value="">{`Semua ${label.toLowerCase()}`}</option>
      {opsi.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );

  return (
    <>
      <Kepala judul="Kalender jadwal">{bisaTambah && <Tombol jenis="utama" ikon={Plus} onClick={() => setForm({})}>Tambah jadwal</Tombol>}</Kepala>
      <div className="panel p-6">
        <div className="mb-5 flex flex-wrap gap-3">
          {pilih('project_id', 'Project', project)}{pilih('lokasi_id', 'Lokasi', lokasi)}{pilih('status', 'Status', opsiDari(STATUS_JADWAL))}
        </div>
        {api.error && <p role="alert" className="mb-4 text-bahaya">{api.error.message}</p>}
        <div className={api.memuat ? 'opacity-70' : ''}>
          <FullCalendar plugins={[dayGrid, timeGrid, interaction]} locale={id} initialView="dayGridMonth" height="auto" firstDay={1} allDaySlot={false} nowIndicator
            slotMinTime="05:00:00" headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek' }} buttonText={{ today: 'Hari ini', month: 'Bulan', week: 'Minggu' }}
            dayMaxEvents={3} eventDisplay="block" datesSet={pindahRentang} events={acara}
            dateClick={bisaTambah ? (x) => setForm({ tanggal: x.dateStr.slice(0, 10) }) : undefined}
            eventClick={(x) => setDetail(Number(x.event.id))}
            eventContent={({ event }) => {
              const j = event.extendedProps;
              return (
                <div className={`overflow-hidden px-1.5 py-1 leading-tight ${['batal', 'ditunda'].includes(j.status) ? 'opacity-70' : ''}`}>
                  <p className={`truncate text-[13px] font-medium ${j.status === 'batal' ? 'line-through' : ''}`}>{event.title}</p>
                  <p className="truncate text-xs text-white/90">{jam(j.jam_mulai)} {j.nama_lokasi}{['batal', 'ditunda'].includes(j.status) && ` (${labelStatus(j.status).toLowerCase()})`}</p>
                </div>
              );
            }} />
        </div>
      </div>
      {form && <JadwalForm awal={form} onTutup={() => setForm(null)} onSelesai={api.muatUlang} />}
      {detail && <JadwalDetail id={detail} onTutup={() => setDetail(null)} onUbah={api.muatUlang} />}
    </>
  );
}
