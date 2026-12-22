import MasterTabel from '../components/MasterTabel';
import { Kepala } from '../components/ui';
import { CLIENT } from '../lib/master';

export default function Client() {
  return <><Kepala judul="Client" /><MasterTabel cfg={CLIENT} /></>;
}
