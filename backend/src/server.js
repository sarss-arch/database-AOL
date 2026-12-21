import { env } from './config/env.js';
import { createApp } from './app.js';
import { pool, query, refreshStatusTagihan } from './db/pool.js';

const app = createApp();

async function start() {
  try {
    const { rows } = await query("SELECT current_database() AS db, current_setting('server_version') AS versi");
    console.log(`[db] terhubung ke database "${rows[0].db}" (PostgreSQL ${rows[0].versi})`);
  } catch (err) {
    console.error('[db] GAGAL terhubung ke database:', err.message);
    console.error('      Cek DATABASE_URL di file .env');
    process.exit(1);
  }

  // Status "terlambat" bergantung tanggal hari ini: hitung ulang saat start dan tiap 6 jam
  const refreshTagihan = () => refreshStatusTagihan()
    .then((n) => n && console.log(`[job] ${n} status tagihan diperbarui`))
    .catch((e) => console.error('[job] refresh tagihan gagal:', e.message));
  refreshTagihan();
  setInterval(refreshTagihan, 6 * 60 * 60 * 1000).unref();

  const server = app.listen(env.port, () => {
    console.log(`[api] ProdHouse API jalan di http://localhost:${env.port}/api/v1`);
  });

  const shutdown = () => {
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();
