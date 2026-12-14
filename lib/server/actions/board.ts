'use server';
import { requireAdmin } from '../auth';
import { setSetting } from '../db';

/** Guarda cómo armó cada super admin su tablero (orden, tamaño, ocultos). */
export async function saveBoard(json: string) {
  const u = await requireAdmin();
  let l: unknown;
  try { l = JSON.parse(json); } catch { return; }
  if (!Array.isArray(l)) return;
  const clean = l.slice(0, 60).filter((x) => x && typeof x.id === 'string').map((x) => ({ id: String(x.id).slice(0, 40), size: ['s', 'm', 'l'].includes(x.size) ? x.size : 'm', hidden: !!x.hidden }));
  setSetting(`admin_board_${u.id}`, clean);
}
