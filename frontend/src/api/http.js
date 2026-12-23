// Satu pintu untuk semua request ke backend (/api/v1).
const BASE = '/api/v1';
const KUNCI_TOKEN = 'setloka_token';

export const token = {
  ambil: () => localStorage.getItem(KUNCI_TOKEN),
  simpan: (t) => localStorage.setItem(KUNCI_TOKEN, t),
  hapus: () => localStorage.removeItem(KUNCI_TOKEN),
};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    /** Pesan error per field: { nama_field: 'pesan' } */
    this.fields = {};
    if (Array.isArray(details)) details.forEach((d) => { if (d.field) this.fields[d.field] = d.message; });
    else if (details?.field) this.fields[details.field] = message;
  }
}

/** Buang kode aturan "[AB-07]" dan tulis angka uang dari trigger dalam format Rupiah. */
function rapikanPesan(pesan = '') {
  return pesan
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/\b\d{5,}(\.\d+)?\b/g, (n) => `Rp${Math.round(Number(n)).toLocaleString('id-ID')}`);
}

function susunQuery(query = {}) {
  const isi = Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '');
  return isi.length ? `?${new URLSearchParams(isi)}` : '';
}

async function kirim(method, path, { query, body } = {}) {
  const headers = {};
  if (token.ambil()) headers.Authorization = `Bearer ${token.ambil()}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${BASE}${path}${susunQuery(query)}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'Server tidak bisa dihubungi. Pastikan backend sedang berjalan.');
  }
  if (res.ok) return res;

  const json = await res.json().catch(() => null);
  // Ada jawaban, tapi formatnya bukan dari backend SetLoka: biasanya port-nya dipakai project lain.
  if (res.status < 500 && !json?.error?.message) {
    throw new ApiError(res.status, 'SALAH_SERVER', 'Port backend sedang dipakai program lain. Matikan program itu, lalu jalankan backend SetLoka.');
  }
  // Proxy membalas 5xx tanpa JSON kalau backend mati.
  if (!json?.error) throw new ApiError(res.status, 'OFFLINE', 'Server tidak bisa dihubungi. Pastikan backend sedang berjalan.');
  if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('sesi-berakhir'));
  throw new ApiError(res.status, json.error.code, rapikanPesan(json.error.message), json.error.details);
}

const json = (method) => async (path, opsi) => (await kirim(method, path, opsi)).json();

/** GET mengembalikan { data, meta }; yang lain langsung mengembalikan data. */
export const get = json('GET');
export const post = async (path, body = {}) => (await json('POST')(path, { body })).data;
export const put = async (path, body) => (await json('PUT')(path, { body })).data;
export const patch = async (path, body) => (await json('PATCH')(path, { body })).data;
export const del = async (path) => (await json('DELETE')(path)).data;

/** Ambil semua halaman dari endpoint daftar (untuk dropdown dan kalender). */
export async function getSemua(path, query = {}) {
  const hasil = [];
  for (let page = 1; ; page += 1) {
    const { data, meta } = await get(path, { query: { ...query, page, limit: 100 } });
    hasil.push(...data);
    if (!data.length || page >= (meta?.total_pages ?? 1)) return hasil;
  }
}

/** Unduh file (CSV laporan) dengan token login. */
export async function unduh(path, query, namaFile) {
  const res = await kirim('GET', path, { query });
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: namaFile });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
