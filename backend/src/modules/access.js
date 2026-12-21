// Pengecekan kepemilikan: produser hanya boleh mengubah project yang ia pegang (M1).
import { forbidden, notFound } from '../utils/httpError.js';

/** Ambil project (dengan kunci baris bila forUpdate) dan pastikan user boleh mengubahnya. */
export async function loadProjectForWrite(db, user, projectId, { forUpdate = false } = {}) {
  const { rows } = await db.query(
    `SELECT project_id, produser_id, status, tgl_mulai, tgl_selesai FROM project WHERE project_id = $1 ${forUpdate ? 'FOR UPDATE' : ''}`,
    [projectId],
  );
  const project = rows[0];
  if (!project) throw notFound('Project');
  assertOwner(user, project);
  return project;
}

export function assertOwner(user, project) {
  if (user.peran === 'produser' && project.produser_id !== user.produser_id) {
    throw forbidden('Produser hanya bisa mengubah project yang ia pegang');
  }
}

/** Ambil jadwal beserta project-nya, lalu cek kepemilikan. */
export async function loadScheduleForWrite(db, user, jadwalId) {
  const { rows } = await db.query(
    `SELECT j.jadwal_id, j.project_id, j.status, j.tanggal, p.produser_id, p.tgl_mulai, p.tgl_selesai
       FROM jadwal_syuting j JOIN project p USING (project_id)
      WHERE j.jadwal_id = $1 FOR UPDATE OF j`,
    [jadwalId],
  );
  const jadwal = rows[0];
  if (!jadwal) throw notFound('Jadwal');
  assertOwner(user, jadwal);
  return jadwal;
}
