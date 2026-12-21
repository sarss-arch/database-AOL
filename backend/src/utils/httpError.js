export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message, details) => new HttpError(400, 'VALIDATION_ERROR', message, details);
export const unauthorized = (message = 'Silakan login terlebih dahulu') => new HttpError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Anda tidak punya hak akses untuk aksi ini') => new HttpError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Data') => new HttpError(404, 'NOT_FOUND', `${what} tidak ditemukan`);
export const conflict = (message, details) => new HttpError(409, 'CONFLICT', message, details);
