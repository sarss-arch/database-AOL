import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import Layout from './components/Layout';
import { Kepala, Tombol } from './components/ui';
import { useAuth } from './context/Auth';
import { boleh, halamanAwal } from './lib/akses';
import Login from './pages/Login';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const ProjectList = lazy(() => import('./pages/ProjectList'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Kalender = lazy(() => import('./pages/Kalender'));
const Inventaris = lazy(() => import('./pages/Inventaris'));
const DataMaster = lazy(() => import('./pages/DataMaster'));
const Client = lazy(() => import('./pages/Client'));
const ClientProfil = lazy(() => import('./pages/ClientProfil'));
const Crew = lazy(() => import('./pages/Crew'));
const CrewProfil = lazy(() => import('./pages/CrewProfil'));
const Tagihan = lazy(() => import('./pages/Tagihan'));
const TagihanDetail = lazy(() => import('./pages/TagihanDetail'));
const InvoiceCetak = lazy(() => import('./pages/InvoiceCetak'));
const Honor = lazy(() => import('./pages/Honor'));
const Laporan = lazy(() => import('./pages/Laporan'));
const Pengguna = lazy(() => import('./pages/Pengguna'));
const Audit = lazy(() => import('./pages/Audit'));

const Memuat = () => <div className="grid min-h-[60vh] place-items-center text-redup"><Loader2 className="animate-spin" aria-label="Memuat" /></div>;

function Pesan({ judul, isi }) {
  const { user } = useAuth();
  return <div className="py-16"><Kepala judul={judul} sub={isi} /><Tombol to={halamanAwal(user)}>Ke halaman awal</Tombol></div>;
}
function Khusus({ izin, children }) {
  const { user } = useAuth();
  return boleh(user, izin) ? children : <Pesan judul="Halaman ini tidak tersedia untuk peranmu" isi="Hubungi admin kalau kamu membutuhkan aksesnya." />;
}

export default function App() {
  const { user, siap } = useAuth();
  const { pathname } = useLocation();
  if (!siap) return <Memuat />;
  if (!user) return pathname === '/login' ? <Login /> : <Navigate to="/login" state={{ dari: pathname }} replace />;

  return (
    <Suspense fallback={<Memuat />}>
      <Routes>
        <Route path="/tagihan/:id/cetak" element={<InvoiceCetak />} />
        <Route element={<Suspense fallback={<Memuat />}><Layout /></Suspense>}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/project" element={<ProjectList />} />
          <Route path="/project/:id" element={<ProjectDetail />} />
          <Route path="/jadwal" element={<Kalender />} />
          <Route path="/inventaris" element={<Inventaris />} />
          <Route path="/data-master/:jenis?" element={<DataMaster />} />
          <Route path="/client" element={<Client />} />
          <Route path="/client/:id" element={<ClientProfil />} />
          <Route path="/crew" element={<Crew />} />
          <Route path="/crew/:id" element={<CrewProfil />} />
          <Route path="/tagihan" element={<Tagihan />} />
          <Route path="/tagihan/:id" element={<TagihanDetail />} />
          <Route path="/honor" element={<Khusus izin="honor.lihat"><Honor /></Khusus>} />
          <Route path="/laporan/:nama?" element={<Laporan />} />
          <Route path="/pengguna" element={<Khusus izin="admin"><Pengguna /></Khusus>} />
          <Route path="/audit" element={<Khusus izin="admin"><Audit /></Khusus>} />
          <Route path="*" element={<Pesan judul="Halaman tidak ditemukan" isi="Periksa lagi alamatnya, atau kembali ke halaman awal." />} />
        </Route>
        <Route path="/login" element={<Kembali />} />
        <Route path="/" element={<Navigate to={halamanAwal(user)} replace />} />
      </Routes>
    </Suspense>
  );
}

/** Setelah masuk, kembali ke halaman yang tadi dituju. */
function Kembali() {
  const { user } = useAuth();
  const dari = useLocation().state?.dari;
  return <Navigate to={dari && dari !== '/' ? dari : halamanAwal(user)} replace />;
}
