/** Semua warna berupa variabel CSS di src/index.css, dengan nilai berbeda untuk mode terang dan gelap. */
const v = (nama) => `rgb(var(--${nama}) / <alpha-value>)`;
export default {
  darkMode: ['selector', '[data-tema="gelap"]'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Poppins', 'system-ui', 'sans-serif'] },
      boxShadow: { lembut: 'var(--bayang)', angkat: 'var(--bayang-besar)' },
      colors: {
        latar: v('latar'),     // latar halaman
        panel: v('panel'),     // kartu dan dialog
        angkat: v('angkat'),   // hover dan kotak ikon
        isian: v('isian'),     // kolom input
        garis: v('garis'),
        tegas: v('tegas'),     // garis saat hover
        aksen: v('aksen'),     // tautan dan penanda aktif
        utama: v('utama'),     // tombol utama
        langit: v('langit'),   // tombol dan ikon biru muda
        teks: v('teks'),
        redup: v('redup'),
        baik: v('baik'),
        bahaya: v('bahaya'),
      },
    },
  },
  plugins: [],
};
