import { post, put } from '../api/http';
import { useAuth } from '../context/Auth';
import { useUmpan } from '../context/Umpan';
import { pemilikProject } from '../lib/akses';
import { jam, tgl } from '../lib/format';
import { useOpsi } from '../lib/useApi';
import { AlokasiAlat, AlokasiCrew } from './Alokasi';
import { ModalForm } from './Form';

/** Tambah jadwal (sekaligus crew dan alat) atau ubah waktu dan lokasi jadwal. */
export default function JadwalForm({ jadwal, awal, onSelesai, onTutup }) {
  const { user } = useAuth();
  const { gagal } = useUmpan();
  const project = useOpsi(jadwal ? null : 'project', { filter: (p) => !['selesai', 'batal'].includes(p.status) && pemilikProject(user, p) });

  const fields = (isi) => {
    const p = project.find((o) => o.value === Number(isi.project_id))?.data;
    return [
      ...(jadwal ? [] : [{
        nama: 'project_id', label: 'Project', tipe: 'pilih', opsi: project, wajib: true, penuh: true,
        petunjuk: p && `Jadwal harus di antara ${tgl(p.tgl_mulai)} dan ${p.tgl_selesai ? tgl(p.tgl_selesai) : 'seterusnya'}`,
      }]),
      { nama: 'lokasi_id', label: 'Lokasi', tipe: 'pilih', sumber: 'lokasi', wajib: true, penuh: true },
      { nama: 'tanggal', label: 'Tanggal', tipe: 'tanggal', wajib: true, penuh: true, cek: (v) => (p && (v < p.tgl_mulai || (p.tgl_selesai && v > p.tgl_selesai)) ? 'Tanggal di luar rentang project' : null) },
      { nama: 'jam_mulai', label: 'Jam mulai', tipe: 'jam', wajib: true },
      { nama: 'jam_selesai', label: 'Jam selesai', tipe: 'jam', wajib: true, cek: (v, x) => (x.jam_mulai && v <= x.jam_mulai ? 'Jam selesai harus setelah jam mulai' : null) },
      { nama: 'keterangan', label: 'Keterangan', tipe: 'area', penuh: true, petunjuk: 'Contoh: scene yang diambil' },
    ];
  };

  const simpan = async (body, isi) => {
    if (jadwal) return put(`/schedules/${jadwal.jadwal_id}`, body);
    const baru = await post('/schedules', body);
    // Crew dan alat dikirim satu per satu karena masing-masing diperiksa trigger database.
    const tugas = [
      ...isi.crew.map((c) => [c.nama_crew, 'crews', { crew_id: c.crew_id, call_time: c.call_time }]),
      ...isi.alat.map((a) => [a.nama_alat, 'equipment', { alat_id: a.alat_id, jumlah_unit: a.jumlah_unit }]),
    ];
    for (const [nama, path, b] of tugas) {
      try { await post(`/schedules/${baru.jadwal_id}/${path}`, b); } catch (e) { gagal(`${nama} belum masuk ke jadwal. ${e.message}`); }
    }
    return baru;
  };

  return (
    <ModalForm judul={jadwal ? 'Ubah jadwal' : 'Tambah jadwal syuting'} fields={fields} lebar="max-w-2xl"
      awal={jadwal ? { ...jadwal, jam_mulai: jam(jadwal.jam_mulai), jam_selesai: jam(jadwal.jam_selesai) } : { jam_mulai: '08:00', jam_selesai: '17:00', crew: [], alat: [], ...awal }}
      label={jadwal && { lokasi_id: jadwal.nama_lokasi }}
      simpan={simpan} pesan={jadwal ? 'Jadwal diperbarui' : 'Jadwal ditambahkan'} onSelesai={onSelesai} onTutup={onTutup}>
      {!jadwal && ((isi, setIsi) => {
        const ubah = (k, fn) => setIsi((x) => ({ ...x, [k]: fn(x[k]) }));
        return (
          <>
            <h3 className="mb-2 mt-4 font-semibold">Crew yang bertugas</h3>
            <AlokasiCrew projectId={isi.project_id} waktu={isi} dipilih={isi.crew}
              onPilih={(c, call_time) => ubah('crew', (d) => [...d.filter((x) => x.crew_id !== c.crew_id), { crew_id: c.crew_id, nama_crew: c.nama_crew, call_time }])}
              onLepas={(c) => ubah('crew', (d) => d.filter((x) => x.crew_id !== c.crew_id))} />
            <h3 className="mb-2 mt-6 font-semibold">Peralatan</h3>
            <AlokasiAlat waktu={isi} dipilih={isi.alat} onPilih={(a) => ubah('alat', (d) => [...d, a])} onLepas={(a) => ubah('alat', (d) => d.filter((x) => x.alat_id !== a.alat_id))} />
          </>
        );
      })}
    </ModalForm>
  );
}

