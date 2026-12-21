// Persiapan test: database lokal diisi ulang dari skrip database/ milik Kyoko.
// PENGAMAN: test hanya boleh jalan ke database localhost, karena isinya DIHAPUS dan dibuat ulang.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';
import pg from 'pg';

const url = process.env.TEST_DATABASE_URL;
if (!url) {
  throw new Error('Isi TEST_DATABASE_URL dengan database PostgreSQL LOKAL, mis. postgresql://postgres:password@localhost:5432/prodhouse_test');
}
const host = new URL(url).hostname;
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
  throw new Error(`TEST_DATABASE_URL harus database lokal (sekarang: ${host}). Test menghapus semua data, jangan arahkan ke Supabase.`);
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = url;
process.env.DATABASE_SSL = 'false';
process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');

const dbDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database');

export async function resetDatabase() {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query('SET client_min_messages = warning');
    for (const file of ['reset.sql', 'ddl.sql', 'functions.sql', 'views.sql', 'dml.sql']) {
      await client.query(readFileSync(path.join(dbDir, file), 'utf8'));
    }
  } finally {
    await client.end();
  }
}

export async function loadApp() {
  const { createApp } = await import('../src/app.js');
  const { pool } = await import('../src/db/pool.js');
  return { app: createApp(), pool };
}
