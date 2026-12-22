const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/** Date -> 'YYYY-MM-DD' memakai waktu lokal (bukan UTC). */
export const keYmd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hariIni = () => keYmd(new Date());
export const keDate = (ymd) => { const [y, m, d] = ymd.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const tambahHari = (ymd, n) => { const d = keDate(ymd); d.setDate(d.getDate() + n); return keYmd(d); };

export const tgl = (ymd) => { if (!ymd) return '-'; const d = keDate(ymd); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; };
export const tglHari = (ymd) => { const d = keDate(ymd); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`; };
export const bulan = (ymd, pendek) => { const d = keDate(ymd); return `${BULAN[d.getMonth()]} ${pendek ? String(d.getFullYear()).slice(2) : d.getFullYear()}`; };
export const waktu = (iso) => { const d = new Date(iso); return `${tgl(keYmd(d))}, ${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`; };
export const jam = (t) => (t ? t.slice(0, 5) : '-');
export const rentangJam = (a, b) => `${jam(a)}–${jam(b)}`;

export const angka = (n) => Number(n ?? 0).toLocaleString('id-ID');
export const rupiah = (n) => (n === null || n === undefined ? '-' : `${n < 0 ? '-' : ''}Rp${Math.abs(Math.round(n)).toLocaleString('id-ID')}`);
/** Rp126,6 jt / Rp1,2 M: untuk kartu dan sumbu grafik. */
export const rupiahRingkas = (n = 0) => {
  const f = (v) => v.toLocaleString('id-ID', { maximumFractionDigits: 1 });
  if (Math.abs(n) >= 1e9) return `Rp${f(n / 1e9)} M`;
  if (Math.abs(n) >= 1e6) return `Rp${f(n / 1e6)} jt`;
  return rupiah(n);
};
