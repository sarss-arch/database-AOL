// Mode terang dan gelap. Pilihan disimpan di browser; index.html memasangnya sebelum halaman digambar.
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

export default function TombolTema({ className = '' }) {
  const [tema, setTema] = useState(document.documentElement.dataset.tema);
  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    localStorage.setItem('setloka_tema', tema);
  }, [tema]);
  const gelap = tema === 'gelap';
  const label = gelap ? 'Ganti ke mode terang' : 'Ganti ke mode gelap';
  return (
    <button type="button" onClick={() => setTema(gelap ? 'terang' : 'gelap')} aria-label={label} title={label}
      className={`grid h-10 w-10 place-items-center rounded-xl text-redup hover:bg-angkat hover:text-teks ${className}`}>
      {gelap ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
}
