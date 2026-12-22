import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { get, post, token } from '../api/http';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [siap, setSiap] = useState(!token.ambil());
  const [pesan, setPesan] = useState('');

  const keluar = useCallback((alasan = '') => {
    token.hapus();
    setUser(null);
    setPesan(alasan);
  }, []);

  // Pulihkan sesi dari token yang tersimpan.
  useEffect(() => {
    if (!token.ambil()) return;
    get('/auth/me')
      .then(({ data }) => setUser(data))
      .catch((e) => { if (e.status !== 401) setPesan(e.message); })
      .finally(() => setSiap(true));
  }, []);

  useEffect(() => {
    const habis = () => keluar('Sesi sudah berakhir. Silakan masuk lagi.');
    window.addEventListener('sesi-berakhir', habis);
    return () => window.removeEventListener('sesi-berakhir', habis);
  }, [keluar]);

  const masuk = useCallback(async (email, password) => {
    const data = await post('/auth/login', { email, password });
    token.simpan(data.token);
    setPesan('');
    setUser(data.user);
    return data.user;
  }, []);

  const nilai = useMemo(() => ({ user, siap, pesan, masuk, keluar }), [user, siap, pesan, masuk, keluar]);
  return <Ctx.Provider value={nilai}>{children}</Ctx.Provider>;
}
