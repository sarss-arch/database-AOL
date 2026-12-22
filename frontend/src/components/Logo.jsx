import lengkap from '../assets/logo-house.png';
import ringkas from '../assets/logo-house-ringkas.png';

/** Logo HOUSE: biru tua di mode terang, putih di mode gelap. */
export default function Logo({ penuh, className = '' }) {
  return <span role="img" aria-label="HOUSE, Production House Management System" className={`logo ${penuh ? 'aspect-[1127/385]' : 'aspect-[968/326]'} ${className}`} style={{ '--gambar': `url(${penuh ? lengkap : ringkas})` }} />;
}
