import { useNavigate, useParams } from 'react-router-dom';
import MasterTabel from '../components/MasterTabel';
import { Kepala, Tab } from '../components/ui';
import { DATA_MASTER } from '../lib/master';

export default function DataMaster() {
  const { jenis } = useParams();
  const pindah = useNavigate();
  const aktif = DATA_MASTER[jenis] ? jenis : 'lokasi';
  return (
    <>
      <Kepala judul="Data master" />
      <Tab label="Jenis data master" aktif={aktif} onPilih={(k) => pindah(`/data-master/${k}`)} pilihan={Object.entries(DATA_MASTER).map(([k, [judul]]) => [k, judul])} />
      <MasterTabel key={aktif} cfg={DATA_MASTER[aktif][1]} />
    </>
  );
}
