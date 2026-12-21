// Test integrasi API (PRD 19.2 TA-01..TA-08 + aturan database lewat API).
// Jalankan: TEST_DATABASE_URL=postgresql://...@localhost:5432/prodhouse_test npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { loadApp, resetDatabase } from './helpers.js';

let app;
let pool;
const tokens = {};
const api = (method, url, role = 'admin') =>
  request(app)[method](`/api/v1${url}`).set('Authorization', `Bearer ${tokens[role]}`);

async function login(email) {
  const res = await request(app).post('/api/v1/auth/login').send({ email, password: 'demo12345' });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body.data;
}

// Data yang dibuat test ini (tahun 2027 supaya tidak bentrok dengan data dummy)
const ctx = {};

before(async () => {
  await resetDatabase();
  ({ app, pool } = await loadApp());
  tokens.admin = (await login('admin@prodhouse.id')).token;
  tokens.finance = (await login('finance@prodhouse.id')).token;
  const rizky = await login('rizky.hakim@prodhouse.id');
  tokens.produser = rizky.token;
  ctx.produserId = rizky.user.produser_id;
  const nadia = await login('nadia.permata@prodhouse.id');
  tokens.produser2 = nadia.token;
});

after(async () => {
  await pool?.end();
});

describe('Autentikasi dan hak akses', () => {
  test('TA-01 login dengan password salah -> 401 tanpa menyebut mana yang salah', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'admin@prodhouse.id', password: 'salah' });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Email atau password salah');
  });

  test('tanpa token -> 401, token palsu -> 401', async () => {
    assert.equal((await request(app).get('/api/v1/projects')).status, 401);
    assert.equal((await request(app).get('/api/v1/projects').set('Authorization', 'Bearer abc')).status, 401);
  });

  test('GET /auth/me mengembalikan data user tanpa password_hash', async () => {
    const res = await api('get', '/auth/me', 'produser');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.peran, 'produser');
    assert.equal(res.body.data.password_hash, undefined);
  });

  test('TA-02 finance menambah crew ke project -> 403', async () => {
    const res = await api('post', '/projects/1/crews', 'finance').send({ crew_id: 1, peran: 'x', honor: 1 });
    assert.equal(res.status, 403);
  });

  test('users dan audit log hanya untuk admin', async () => {
    assert.equal((await api('get', '/users', 'finance')).status, 403);
    assert.equal((await api('get', '/audit-logs', 'produser')).status, 403);
    assert.equal((await api('get', '/users')).status, 200);
  });

  test('laporan keuangan tidak bisa dibuka produser, laporan operasional tidak bisa dibuka finance', async () => {
    assert.equal((await api('get', '/reports/pendapatan-bulanan', 'produser')).status, 403);
    assert.equal((await api('get', '/reports/alat-terpopuler', 'finance')).status, 403);
  });
});

describe('Data master', () => {
  test('TA-04 field wajib kosong -> 400 dengan daftar field', async () => {
    const res = await api('post', '/clients').send({ nama_client: '' });
    assert.equal(res.status, 400);
    const fields = res.body.error.details.map((d) => d.field);
    assert.ok(fields.includes('nama_client'));
    assert.ok(fields.includes('no_telp'));
  });

  test('TA-05 teks berisi SQL injection disimpan sebagai teks biasa', async () => {
    const evil = "Robert'); DROP TABLE client;--";
    const res = await api('post', '/clients').send({ nama_client: evil, no_telp: '081299990000' });
    assert.equal(res.status, 201);
    assert.equal(res.body.data.nama_client, evil);
    const list = await api('get', `/clients?search=${encodeURIComponent('DROP TABLE')}`);
    assert.equal(list.body.meta.total, 1);
    ctx.clientId = res.body.data.client_id;
  });

  test('email duplikat -> 409 DUPLICATE', async () => {
    const res = await api('post', '/clients').send({ nama_client: 'Dobel', no_telp: '081299990001', email: 'andini@segaralami.co.id' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'DUPLICATE');
  });

  test('pagination, sort, dan filter', async () => {
    const res = await api('get', '/crews?page=2&limit=10&sort=nama_crew&order=desc');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 10);
    assert.equal(res.body.meta.page, 2);
    assert.equal(res.body.meta.total, 25);
    assert.equal((await api('get', '/crews?limit=7')).status, 400);
  });

  test('update parsial tidak menimpa field lain dengan nilai default', async () => {
    const lok = await api('post', '/locations').send({ nama_lokasi: 'Studio Test', alamat: 'Jl. Test 1', kota: 'Jakarta', biaya_sewa: 2500000 });
    assert.equal(lok.status, 201);
    ctx.lokasiA = lok.body.data.lokasi_id;
    const upd = await api('put', `/locations/${ctx.lokasiA}`).send({ kontak_pengelola: 'Pak Budi' });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.data.biaya_sewa, 2500000);
    const lokB = await api('post', '/locations').send({ nama_lokasi: 'Studio Test B', alamat: 'Jl. Test 2', kota: 'Jakarta' });
    ctx.lokasiB = lokB.body.data.lokasi_id;
  });

  test('hapus client = nonaktifkan (soft delete)', async () => {
    const res = await api('delete', `/clients/${ctx.clientId}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.data.deleted, 'soft');
    assert.equal((await api('get', `/clients/${ctx.clientId}`)).body.data.is_active, false);
  });

  test('hapus jabatan yang masih dipakai crew -> 409 IN_USE', async () => {
    const res = await api('delete', '/positions/1');
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'IN_USE');
  });

  test('produser tidak boleh menghapus data master', async () => {
    assert.equal((await api('delete', '/locations/1', 'produser')).status, 403);
  });
});

describe('Alur project lengkap (TA-08) dan aturan database', () => {
  test('produser membuat project -> kode otomatis, status draft, produser_id dari akunnya', async () => {
    const res = await api('post', '/projects', 'produser').send({
      judul_project: 'Iklan Test API', client_id: 1, jenis_id: 1,
      tgl_mulai: '2027-03-01', tgl_selesai: '2027-03-31', nilai_project: 100000000,
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.match(res.body.data.kode_project, /^PRJ-2027-\d{3}$/);
    assert.equal(res.body.data.status, 'draft');
    assert.equal(res.body.data.produser_id, ctx.produserId);
    ctx.projectId = res.body.data.project_id;
  });

  test('TA-03 produser lain mengubah project ini -> 403', async () => {
    const res = await api('put', `/projects/${ctx.projectId}`, 'produser2').send({ judul_project: 'Dibajak' });
    assert.equal(res.status, 403);
  });

  test('alur status tidak valid (draft -> selesai) -> 409', async () => {
    const res = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'selesai' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, 'BUSINESS_RULE');
  });

  test('draft -> konfirmasi -> pra_produksi', async () => {
    for (const status of ['konfirmasi', 'pra_produksi']) {
      const res = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status });
      assert.equal(res.status, 200, JSON.stringify(res.body));
    }
  });

  test('finance membuat tagihan DP dan pelunasan; nomor invoice otomatis', async () => {
    const dp = await api('post', '/invoices', 'finance').send({ project_id: ctx.projectId, tahap: 'dp', jumlah_tagihan: 30000000, tgl_terbit: '2027-02-20', jatuh_tempo: '2027-02-28' });
    assert.equal(dp.status, 201, JSON.stringify(dp.body));
    assert.match(dp.body.data.no_invoice, /^INV-2027-\d{4}$/);
    ctx.dpId = dp.body.data.tagihan_id;
    const lunas = await api('post', '/invoices', 'finance').send({ project_id: ctx.projectId, tahap: 'pelunasan', jumlah_tagihan: 70000000, tgl_terbit: '2027-02-20', jatuh_tempo: '2027-04-15' });
    assert.equal(lunas.status, 201);
    ctx.pelunasanId = lunas.body.data.tagihan_id;
  });

  test('TD-06 total tagihan melebihi nilai project -> 409 [AB-12]', async () => {
    const res = await api('post', '/invoices', 'finance').send({ project_id: ctx.projectId, tahap: 'termin', jumlah_tagihan: 1, tgl_terbit: '2027-02-20' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-12');
  });

  test('TD-08 masuk produksi sebelum DP lunas -> 409 [AB-13]', async () => {
    const res = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'produksi' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-13');
  });

  test('menambah crew, crew dobel -> 409', async () => {
    for (const crew_id of [1, 2]) {
      const res = await api('post', `/projects/${ctx.projectId}/crews`, 'produser').send({ crew_id, peran: 'Kamera', honor: 5000000 });
      assert.equal(res.status, 201, JSON.stringify(res.body));
    }
    const dup = await api('post', `/projects/${ctx.projectId}/crews`, 'produser').send({ crew_id: 1, peran: 'Lagi', honor: 1 });
    assert.equal(dup.status, 409);
  });

  test('jadwal di luar rentang project -> 400', async () => {
    const res = await api('post', '/schedules', 'produser').send({ project_id: ctx.projectId, lokasi_id: ctx.lokasiA, tanggal: '2027-05-01', jam_mulai: '08:00', jam_selesai: '12:00' });
    assert.equal(res.status, 400);
  });

  test('TD-02 / TA-06 dua jadwal di lokasi yang sama dan jam beririsan -> 409', async () => {
    const a = await api('post', '/schedules', 'produser').send({ project_id: ctx.projectId, lokasi_id: ctx.lokasiA, tanggal: '2027-03-10', jam_mulai: '08:00', jam_selesai: '12:00' });
    assert.equal(a.status, 201, JSON.stringify(a.body));
    ctx.jadwalA = a.body.data.jadwal_id;
    const b = await api('post', '/schedules', 'produser').send({ project_id: ctx.projectId, lokasi_id: ctx.lokasiA, tanggal: '2027-03-10', jam_mulai: '11:00', jam_selesai: '14:00' });
    assert.equal(b.status, 409);
    assert.equal(b.body.error.code, 'SCHEDULE_CONFLICT');
    assert.match(b.body.error.message, /Lokasi sudah dipakai/);
  });

  test('jadwal kedua di lokasi lain, jam beririsan -> boleh', async () => {
    const b = await api('post', '/schedules', 'produser').send({ project_id: ctx.projectId, lokasi_id: ctx.lokasiB, tanggal: '2027-03-10', jam_mulai: '10:00', jam_selesai: '15:00' });
    assert.equal(b.status, 201);
    ctx.jadwalB = b.body.data.jadwal_id;
    const c = await api('post', '/schedules', 'produser').send({ project_id: ctx.projectId, lokasi_id: ctx.lokasiB, tanggal: '2027-03-11', jam_mulai: '08:00', jam_selesai: '10:00' });
    assert.equal(c.status, 201);
    ctx.jadwalC = c.body.data.jadwal_id;
  });

  test('TD-05 crew di dua jadwal yang beririsan -> 409 [AB-08]', async () => {
    assert.equal((await api('post', `/schedules/${ctx.jadwalA}/crews`, 'produser').send({ crew_id: 1, call_time: '07:00' })).status, 201);
    const res = await api('post', `/schedules/${ctx.jadwalB}/crews`, 'produser').send({ crew_id: 1 });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-08');
  });

  test('crew yang belum masuk project tidak bisa ditugaskan ke jadwal -> 400', async () => {
    const res = await api('post', `/schedules/${ctx.jadwalA}/crews`, 'produser').send({ crew_id: 20 });
    assert.equal(res.status, 400);
  });

  test('TD-03 alokasi alat melebihi stok di waktu yang sama -> 409 [AB-09]', async () => {
    const alat = await api('post', '/equipment').send({ kode_alat: 'TST-001', nama_alat: 'Kamera Test', kategori_id: 1, stok: 2 });
    assert.equal(alat.status, 201, JSON.stringify(alat.body));
    ctx.alatId = alat.body.data.alat_id;
    assert.equal((await api('post', `/schedules/${ctx.jadwalA}/equipment`, 'produser').send({ alat_id: ctx.alatId, jumlah_unit: 2 })).status, 201);
    const res = await api('post', `/schedules/${ctx.jadwalB}/equipment`, 'produser').send({ alat_id: ctx.alatId, jumlah_unit: 1 });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-09');
    const inv = await api('get', `/equipment/${ctx.alatId}/availability?tanggal=2027-03-10&jam_mulai=09:00&jam_selesai=10:00`, 'produser');
    assert.equal(inv.body.data.stok_tersedia, 0);
  });

  test('TD-04 alat berkondisi maintenance tidak bisa dialokasikan -> 409 [AB-10]', async () => {
    const m = await api('post', `/equipment/${ctx.alatId}/maintenance`, 'produser').send({ tgl_mulai: '2027-03-01', deskripsi: 'Servis sensor' });
    assert.equal(m.status, 201);
    assert.equal((await api('get', `/equipment/${ctx.alatId}`)).body.data.kondisi, 'maintenance');
    const res = await api('post', `/schedules/${ctx.jadwalC}/equipment`, 'produser').send({ alat_id: ctx.alatId, jumlah_unit: 1 });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-10');
    const done = await api('put', `/equipment/${ctx.alatId}/maintenance/${m.body.data.maintenance_id}`, 'produser').send({ tgl_selesai: '2027-03-05' });
    assert.equal(done.status, 200);
    assert.equal((await api('get', `/equipment/${ctx.alatId}`)).body.data.kondisi, 'baik');
  });

  test('mengubah jam jadwal sehingga bentrok dengan alokasi crew -> 409 (dicek ulang backend)', async () => {
    assert.equal((await api('post', `/schedules/${ctx.jadwalC}/crews`, 'produser').send({ crew_id: 1 })).status, 201);
    // jadwal C dipindah ke jam yang sama dengan jadwal A, padahal crew 1 ada di keduanya
    const res = await api('put', `/schedules/${ctx.jadwalC}`, 'produser').send({ tanggal: '2027-03-10', jam_mulai: '09:00', jam_selesai: '10:00' });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.rule, 'AB-08');
    const after = await api('get', `/schedules/${ctx.jadwalC}`);
    assert.equal(after.body.data.tanggal, '2027-03-11'); // perubahan di-ROLLBACK
  });

  test('pembayaran berlebih -> 409, bayar DP penuh -> status lunas, lalu boleh produksi', async () => {
    const over = await api('post', `/invoices/${ctx.dpId}/payments`, 'finance').send({ tgl_bayar: '2027-02-25', jumlah: 30000001, metode: 'transfer' });
    assert.equal(over.status, 409);
    const half = await api('post', `/invoices/${ctx.dpId}/payments`, 'finance').send({ tgl_bayar: '2027-02-25', jumlah: 10000000, metode: 'transfer', bukti_ref: 'TRX-1' });
    assert.equal(half.status, 201, JSON.stringify(half.body));
    assert.equal(half.body.data.sisa, 20000000);
    const rest = await api('post', `/invoices/${ctx.dpId}/payments`, 'finance').send({ tgl_bayar: '2027-02-26', jumlah: 20000000, metode: 'qris' });
    assert.equal(rest.body.data.status_tersimpan, 'lunas');
    assert.equal(rest.body.data.pembayaran.length, 2);
    const prod = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'produksi' });
    assert.equal(prod.status, 200, JSON.stringify(prod.body));
  });

  test('TD-09/M9 honor yang sudah dibayar tidak bisa diubah', async () => {
    const pay = await api('patch', `/projects/${ctx.projectId}/crews/2/pay`, 'finance').send({ tgl_bayar_honor: '2027-03-31' });
    assert.equal(pay.status, 200);
    const res = await api('put', `/projects/${ctx.projectId}/crews/2`, 'produser').send({ honor: 9999999 });
    assert.equal(res.status, 409);
  });

  test('AB-14 selesai sebelum semua tagihan lunas -> 409, setelah lunas -> 200', async () => {
    assert.equal((await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'pasca_produksi' })).status, 200);
    const early = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'selesai' });
    assert.equal(early.status, 409);
    assert.equal(early.body.error.details.rule, 'AB-14');
    await api('post', `/invoices/${ctx.pelunasanId}/payments`, 'finance').send({ tgl_bayar: '2027-04-10', jumlah: 70000000, metode: 'transfer' });
    const done = await api('patch', `/projects/${ctx.projectId}/status`, 'produser').send({ status: 'selesai' });
    assert.equal(done.status, 200);
    assert.deepEqual(done.body.data.status_berikutnya, []);
  });

  test('detail project berisi crew, jadwal + alat, tagihan, dan ringkasan biaya', async () => {
    const res = await api('get', `/projects/${ctx.projectId}`, 'finance');
    assert.equal(res.status, 200);
    const d = res.body.data;
    assert.equal(d.crew.length, 2);
    assert.equal(d.jadwal.length, 3);
    assert.equal(d.jadwal.find((j) => j.jadwal_id === ctx.jadwalA).peralatan.length, 1);
    assert.equal(d.tagihan.length, 2);
    assert.equal(d.ringkasan.total_dibayar, 100000000);
    assert.equal(d.ringkasan.sisa_tagihan, 0);
  });

  test('tagihan dengan pembayaran tidak bisa dihapus -> 409', async () => {
    assert.equal((await api('delete', `/invoices/${ctx.dpId}`, 'finance')).status, 409);
  });

  test('audit log mencatat user yang mengubah data', async () => {
    const res = await api('get', `/audit-logs?nama_tabel=project&record_id=${ctx.projectId}&limit=50`);
    assert.equal(res.status, 200);
    assert.ok(res.body.data.length >= 6);
    assert.ok(res.body.data.every((r) => r.user_email !== null), 'semua perubahan punya user');
    assert.ok(res.body.data.some((r) => r.user_email === 'rizky.hakim@prodhouse.id'));
  });
});

describe('Dashboard dan laporan', () => {
  test('dashboard admin berisi angka keuangan, produser tidak', async () => {
    const admin = await api('get', '/dashboard');
    assert.equal(admin.status, 200);
    assert.ok('total_piutang' in admin.body.data.kartu);
    const prod = await api('get', '/dashboard', 'produser');
    assert.ok(!('total_piutang' in prod.body.data.kartu));
    assert.ok('project_saya' in prod.body.data.kartu);
  });

  test('semua laporan untuk admin berjalan', async () => {
    const list = await api('get', '/reports');
    assert.equal(list.body.data.length, 15);
    for (const r of list.body.data) {
      const res = await api('get', `/reports/${r.nama}?tanggal=2026-12-12`);
      assert.equal(res.status, 200, `${r.nama}: ${JSON.stringify(res.body)}`);
    }
    const crew = await api('get', '/reports/bentrok-crew');
    assert.equal(crew.body.data.length, 0, 'tidak boleh ada crew bentrok');
  });

  test('TA-07 export laporan CSV', async () => {
    const res = await api('get', '/reports/project-per-jenis/export');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /text\/csv/);
    const lines = res.text.replace(/^\uFEFF/, '').split('\r\n');
    assert.equal(lines[0], 'nama_jenis,jumlah_project,selesai,batal,total_nilai,rata_rata_nilai');
    assert.equal(lines.length, 7);
  });

  test('refresh materialized view dan status tagihan', async () => {
    assert.equal((await api('post', '/reports/refresh', 'finance')).status, 200);
    assert.equal((await api('post', '/invoices/refresh-status', 'finance')).status, 200);
  });
});
