import { useState } from 'react';
import Modal from '../components/Modal';
import Tabel from '../components/Tabel';
import { Badge, Kepala } from '../components/ui';
import { waktu } from '../lib/format';
import { AKSI, opsiDari, TABEL_AUDIT } from '../lib/konstanta';

const WARNA = { INSERT: 'hijau', UPDATE: 'biru', DELETE: 'merah' };
const ABAIKAN = ['created_at', 'updated_at'];
const berubah = (l) => Object.keys({ ...l.data_lama, ...l.data_baru }).filter((k) => !ABAIKAN.includes(k) && (l.aksi !== 'UPDATE' || JSON.stringify(l.data_lama[k]) !== JSON.stringify(l.data_baru[k])));
const teks = (v) => (v === null || v === undefined || v === '' ? '-' : typeof v === 'object' ? JSON.stringify(v) : String(v));

export default function Audit() {
  const [log, setLog] = useState(null);
  return (
    <>
      <Kepala judul="Audit log" sub="Perubahan pada data project, tagihan, pembayaran, dan crew project." />
      <Tabel path="/audit-logs" cari="Cari tabel atau email" urutAwal="waktu" arahAwal="desc" idBaris={(l) => l.log_id}
        filter={[{ nama: 'nama_tabel', label: 'Tabel', opsi: opsiDari(TABEL_AUDIT) }, { nama: 'aksi', label: 'Aksi', opsi: opsiDari(AKSI) }]} rentang="Dari"
        kolom={[
          { kunci: 'waktu', label: 'Waktu', urut: true, kelas: 'whitespace-nowrap', isi: (l) => <button type="button" className="tautan" onClick={() => setLog(l)}>{waktu(l.waktu)}</button> },
          { kunci: 'nama_tabel', label: 'Tabel', urut: true, isi: (l) => TABEL_AUDIT[l.nama_tabel] ?? l.nama_tabel }, { kunci: 'record_id', label: 'ID data', kanan: true },
          { kunci: 'aksi', label: 'Aksi', isi: (l) => <Badge warna={WARNA[l.aksi]}>{AKSI[l.aksi]}</Badge> },
          { kunci: 'kolom', label: 'Kolom yang berubah', kelas: 'text-redup', isi: (l) => (l.aksi === 'UPDATE' ? berubah(l).join(', ') || 'tidak ada' : 'semua kolom') },
          { kunci: 'user_email', label: 'Oleh', isi: (l) => l.user_email ?? <span className="text-redup">Sistem</span> },
        ]} />
      {log && (
        <Modal judul={`${AKSI[log.aksi]} ${TABEL_AUDIT[log.nama_tabel] ?? log.nama_tabel} #${log.record_id}`} onTutup={() => setLog(null)} lebar="max-w-3xl">
          <p className="mb-4 text-redup">{waktu(log.waktu)}, oleh {log.user_email ?? 'sistem'}</p>
          {berubah(log).length === 0 ? <p>Tidak ada nilai yang berubah.</p> : (
            <div className="overflow-x-auto"><table className="w-full text-left"><thead><tr className="border-b border-garis text-[13px] text-redup"><th className="py-2 pr-4 font-medium">Kolom</th>{log.data_lama && <th className="py-2 pr-4 font-medium">Sebelum</th>}{log.data_baru && <th className="py-2 font-medium">Sesudah</th>}</tr></thead>
              <tbody>{berubah(log).map((k) => <tr key={k} className="border-b border-garis/60 align-top"><td className="py-2 pr-4 text-redup">{k}</td>{log.data_lama && <td className="break-words py-2 pr-4">{teks(log.data_lama[k])}</td>}{log.data_baru && <td className="break-words py-2">{teks(log.data_baru[k])}</td>}</tr>)}</tbody></table></div>
          )}
        </Modal>
      )}
    </>
  );
}
