import pg from 'pg';
import { env } from '../config/env.js';

// Ubah tipe hasil query agar mudah dipakai frontend:
// DATE tetap string 'YYYY-MM-DD' (tanpa geser zona waktu), NUMERIC dan BIGINT jadi number.
pg.types.setTypeParser(1082, (v) => v);                 // date
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // numeric
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));   // int8 / bigint (COUNT)

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: env.databaseSsl ? { rejectUnauthorized: false } : false,
  max: env.dbPoolMax,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('[db] koneksi idle error:', err.message);
});

/** Query biasa (baca data). */
export function query(text, params) {
  return pool.query(text, params);
}

/**
 * Menjalankan fn di dalam satu transaksi.
 * userId dikirim ke database lewat set_config('app.user_id') agar trigger audit_log
 * tahu siapa yang mengubah data (lihat database/README.md).
 * Jika fn melempar error, seluruh perubahan di-ROLLBACK.
 */
export async function withTransaction(userId, fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (userId) {
      await client.query("SELECT set_config('app.user_id', $1, true)", [String(userId)]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Hitung ulang status tagihan yang berubah karena tanggal (mis. lewat jatuh tempo -> 'terlambat').
 * Mirip CALL sp_refresh_status_tagihan(), tetapi hanya menyentuh baris yang statusnya benar-benar
 * berubah, supaya audit_log tidak terisi baris yang tidak mengubah apa pun.
 * Trigger trg_hitung_status_tagihan yang menghitung status barunya.
 */
export async function refreshStatusTagihan(db = pool) {
  const { rowCount } = await db.query(`
    UPDATE tagihan t SET updated_at = now()
      FROM (SELECT t2.tagihan_id, COALESCE(SUM(p.jumlah), 0) AS dibayar
              FROM tagihan t2 LEFT JOIN pembayaran p USING (tagihan_id)
             WHERE t2.status <> 'lunas'
             GROUP BY t2.tagihan_id) b
     WHERE t.tagihan_id = b.tagihan_id
       AND t.status <> fn_status_tagihan(t.jumlah_tagihan, b.dibayar, t.jatuh_tempo)`);
  return rowCount;
}
