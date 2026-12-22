/** Garis bergelombang tipis di atas kartu berwarna. */
const GARIS = Array.from({ length: 26 }, (_, i) => {
  const y = -40 + i * 13;
  return `M-10 ${y}C40 ${y - 34} 70 ${y + 40} 120 ${y + 8}S190 ${y - 28} 230 ${y + 16}`;
}).join('');

export default function Gelombang() {
  return (
    <svg viewBox="0 0 220 260" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 -z-10 h-full w-full" aria-hidden>
      <path d={GARIS} fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="1.2" />
    </svg>
  );
}
