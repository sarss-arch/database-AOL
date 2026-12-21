import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError.js';

// Pesan ramah untuk constraint yang ada di database/ddl.sql
const CONSTRAINT_MESSAGES = {
  ck_client_telp: 'Nomor telepon harus 8–15 digit angka (boleh diawali +)',
  ck_produser_telp: 'Nomor telepon harus 8–15 digit angka (boleh diawali +)',
  ck_crew_telp: 'Nomor telepon harus 8–15 digit angka (boleh diawali +)',
  ck_client_email: 'Format email tidak valid',
  ck_produser_email: 'Format email tidak valid',
  ck_crew_email: 'Format email tidak valid',
  ck_lokasi_biaya: 'Biaya sewa tidak boleh negatif',
  ck_peralatan_stok: 'Stok tidak boleh negatif',
  ck_maint_tanggal: 'Tanggal selesai maintenance tidak boleh sebelum tanggal mulai',
  ck_maint_biaya: 'Biaya maintenance tidak boleh negatif',
  ck_project_tanggal: 'Tanggal selesai project tidak boleh sebelum tanggal mulai',
  ck_project_nilai: 'Nilai project harus lebih dari 0',
  ck_pc_honor: 'Honor tidak boleh negatif',
  ck_pc_bayar: 'Tanggal bayar honor wajib diisi jika honor ditandai sudah dibayar',
  ck_jadwal_jam: 'Jam selesai harus setelah jam mulai',
  ck_jp_unit: 'Jumlah unit harus lebih dari 0',
  ck_tagihan_jumlah: 'Jumlah tagihan harus lebih dari 0',
  ck_tagihan_tempo: 'Jatuh tempo tidak boleh sebelum tanggal terbit',
  ck_bayar_jumlah: 'Jumlah pembayaran harus lebih dari 0',
  ck_user_produser: 'Akun produser wajib terhubung ke data produser, peran lain tidak boleh',
  ex_jadwal_lokasi: '[AB-07] Lokasi sudah dipakai di jam tersebut',
  ex_maint_overlap: 'Periode maintenance alat ini tumpang tindih dengan maintenance lain',
};

function fromPostgres(err) {
  const friendly = CONSTRAINT_MESSAGES[err.constraint];
  const rule = err.message?.match(/\[(AB-\d+|M\d+)\]/)?.[1];

  switch (err.code) {
    case '23P01': // EXCLUDE + trigger bentrok jadwal/crew/stok
      return new HttpError(409, 'SCHEDULE_CONFLICT', friendly ?? err.message, rule ? { rule } : undefined);
    case 'P0001': // RAISE EXCEPTION dari trigger/procedure (aturan bisnis)
      return new HttpError(409, 'BUSINESS_RULE', err.message, rule ? { rule } : undefined);
    case '23505': { // UNIQUE
      const field = err.detail?.match(/Key \(([^)]+)\)/)?.[1];
      return new HttpError(409, 'DUPLICATE', field ? `${field} sudah dipakai data lain` : 'Data sudah ada', field ? { field } : undefined);
    }
    case '23001': // ON DELETE RESTRICT (data masih dirujuk)
      return new HttpError(409, 'IN_USE', 'Data masih dipakai oleh data lain sehingga tidak bisa dihapus');
    case '23503': // FOREIGN KEY
      if (err.detail?.includes('is still referenced')) {
        return new HttpError(409, 'IN_USE', 'Data masih dipakai oleh data lain sehingga tidak bisa dihapus');
      }
      return new HttpError(400, 'INVALID_REFERENCE', 'Data yang dirujuk tidak ditemukan', { detail: err.detail });
    case '23514': // CHECK
      return new HttpError(400, 'CHECK_VIOLATION', friendly ?? 'Nilai tidak memenuhi aturan data', { constraint: err.constraint });
    case '23502': // NOT NULL
      return new HttpError(400, 'REQUIRED', `Kolom ${err.column} wajib diisi`, { field: err.column });
    case '22P02': // invalid text representation (mis. enum salah)
    case '22007':
    case '22008':
    case '22003':
      return new HttpError(400, 'INVALID_INPUT', 'Format data tidak valid', { detail: err.message });
    default:
      return null;
  }
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let httpErr = null;

  if (err instanceof HttpError) {
    httpErr = err;
  } else if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    httpErr = new HttpError(400, 'VALIDATION_ERROR', 'Input tidak valid', details);
  } else if (err?.type === 'entity.parse.failed') {
    httpErr = new HttpError(400, 'INVALID_JSON', 'Body request bukan JSON yang valid');
  } else if (typeof err?.code === 'string' && /^[0-9A-Z]{5}$/.test(err.code)) {
    httpErr = fromPostgres(err);
  }

  if (!httpErr) {
    console.error('[error]', err);
    httpErr = new HttpError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan di server');
  }

  const body = { success: false, error: { code: httpErr.code, message: httpErr.message } };
  if (httpErr.details !== undefined) body.error.details = httpErr.details;
  res.status(httpErr.status).json(body);
}

export function notFoundHandler(req, res) {
  res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: `Endpoint ${req.method} ${req.path} tidak ada` } });
}
