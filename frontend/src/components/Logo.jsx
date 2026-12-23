import lengkap from '../assets/logo-setloka.svg';
import ringkas from '../assets/logo-setloka-ringkas.svg';

/** Logo SetLoka: biru tua di mode terang, putih di mode gelap. */
export default function Logo({ penuh, className = '' }) {
  return <span role="img" aria-label="SetLoka, Production House Management System" className={`logo ${penuh ? 'aspect-[561/168]' : 'aspect-[561/126]'} ${className}`} style={{ '--gambar': `url("${penuh ? lengkap : ringkas}")` }} />;
}
