// Membaca dan memeriksa variabel lingkungan (.env) satu kali saat aplikasi mulai.

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Variabel lingkungan ${name} belum diisi. Lihat .env.example.`);
  }
  return value;
}

const databaseUrl = required('DATABASE_URL');
const isLocalDb = /@(localhost|127\.0\.0\.1)[:/]/.test(databaseUrl);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl,
  // Supabase wajib SSL; database lokal tidak.
  databaseSsl: process.env.DATABASE_SSL ? process.env.DATABASE_SSL === 'true' : !isLocalDb,
  dbPoolMax: Number(process.env.DB_POOL_MAX ?? 5),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '8h',
  // Beberapa origin dipisah koma, mis. http://localhost:5173,http://127.0.0.1:5173
  corsOrigin: (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
};

if (env.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET minimal 32 karakter. Buat dengan: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
}
