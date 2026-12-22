import MasterTabel from '../components/MasterTabel';
import { Kepala } from '../components/ui';
import { CREW } from '../lib/master';

export default function Crew() {
  return <><Kepala judul="Crew" /><MasterTabel cfg={CREW} /></>;
}
