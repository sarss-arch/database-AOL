import { z } from 'zod';
import { badRequest } from './httpError.js';

// ---------- Format response (PRD 15.1) ----------
export const ok = (res, data, meta) => res.status(200).json(meta ? { success: true, data, meta } : { success: true, data });
export const created = (res, data) => res.status(201).json({ success: true, data });

// ---------- Skema validasi yang sering dipakai ----------
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal harus YYYY-MM-DD');
export const timeStr = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Format jam harus HH:MM');
export const idParam = z.coerce.number().int().positive();
export const money = z.coerce.number().nonnegative();
export const phone = z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Nomor telepon harus 8–15 digit angka (boleh diawali +)');
export const email = z.string().trim().toLowerCase().email('Format email tidak valid').max(100);

/** Ambil :id (atau param lain) sebagai angka positif. */
export function paramId(req, name = 'id') {
  const parsed = idParam.safeParse(req.params[name]);
  if (!parsed.success) throw badRequest(`Parameter ${name} harus angka positif`);
  return parsed.data;
}

/** Validasi body dengan skema zod (melempar ZodError -> 400). */
export function body(schema, req) {
  return schema.parse(req.body ?? {});
}

/** Hanya kolom yang dikirim (tidak undefined), untuk UPDATE parsial. */
export function definedEntries(obj) {
  return Object.entries(obj).filter(([, v]) => v !== undefined);
}

// ---------- Pagination, pencarian, sorting (F-38, F-39) ----------
const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().refine((n) => [10, 25, 50, 100].includes(n), 'limit harus 10, 25, 50, atau 100').default(10),
  search: z.string().trim().max(100).optional(),
  sort: z.string().optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
});

/**
 * Bangun klausa WHERE/ORDER/LIMIT yang aman dari query string.
 * @param {object} q            req.query
 * @param {object} opts
 * @param {string[]} opts.searchColumns  kolom untuk ILIKE (sudah lengkap dengan alias tabel)
 * @param {object}   opts.sortColumns    nama di URL -> ekspresi SQL (whitelist)
 * @param {string}   opts.defaultSort    nama sort bawaan
 * @param {object}   opts.filters        nama di URL -> { col, schema }
 * @param {Array}    [opts.where]        kondisi tambahan [{ sql: 'x = $?', value }]
 */
export function buildListQuery(q, { searchColumns = [], sortColumns, defaultSort, filters = {}, where = [] }) {
  const p = pageQuery.parse(q);
  const params = [];
  const conds = [];
  const next = (v) => { params.push(v); return `$${params.length}`; };

  if (p.search && searchColumns.length) {
    const ph = next(`%${p.search}%`);
    conds.push(`(${searchColumns.map((c) => `${c}::text ILIKE ${ph}`).join(' OR ')})`);
  }
  for (const [name, def] of Object.entries(filters)) {
    if (q[name] === undefined || q[name] === '') continue;
    const parsed = def.schema.safeParse(q[name]);
    if (!parsed.success) throw badRequest(`Filter ${name} tidak valid`);
    conds.push(`${def.col} ${def.op ?? '='} ${next(parsed.data)}`);
  }
  for (const w of where) {
    conds.push(w.sql.replace('$?', next(w.value)));
  }

  const sortKey = p.sort && sortColumns[p.sort] ? p.sort : defaultSort;
  const orderSql = `${sortColumns[sortKey]} ${p.order.toUpperCase()} NULLS LAST`;

  return {
    whereSql: conds.length ? `WHERE ${conds.join(' AND ')}` : '',
    orderSql: `ORDER BY ${orderSql}`,
    limitSql: `LIMIT ${p.limit} OFFSET ${(p.page - 1) * p.limit}`,
    params,
    page: p.page,
    limit: p.limit,
  };
}

/** Pisahkan kolom _total (COUNT(*) OVER()) dari baris dan susun meta pagination. */
export function paginate(rows, page, limit) {
  const total = rows.length ? Number(rows[0]._total) : 0;
  const data = rows.map(({ _total, ...r }) => r);
  return { data, meta: { page, limit, total, total_pages: Math.ceil(total / limit) } };
}

export const boolQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

/**
 * Versi "update" dari skema create: semua field opsional DAN tanpa nilai default.
 * (zod .partial() tetap mengisi default, sehingga field yang tidak dikirim bisa tertimpa.)
 */
export function updateSchemaOf(schema, extra = {}) {
  const shape = {};
  for (const [key, field] of Object.entries(schema.shape)) {
    let f = field;
    while (f instanceof z.ZodDefault) f = f.unwrap();
    shape[key] = f.optional();
  }
  return z.object({ ...shape, ...extra });
}
