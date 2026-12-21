import 'server-only';
import { revalidatePath } from 'next/cache';
import { db, now } from './db';
import { deletePhotos } from './photos';
import { watchesRetired } from './watches';
import { PUBLIC_OFFSET, parseJSON, type ListingRow } from './listings';

/** Borra un aviso para siempre (fotos incluidas). Deja un resumen sin fotos para el historial de precios. */
export async function deleteListing(l: ListingRow, by: 'negocio' | 'admin') {
  if (['activa', 'reservada'].includes(l.status)) watchesRetired(l.id, l.price);
  db().prepare(
    `INSERT OR REPLACE INTO listing_archive (id, business_id, op, tipo, zona, barrio, lat, lon, price, currency, m2, m2t, dorms, cochera, status, created_at, published_at, deleted_at, deleted_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(l.id, l.business_id, l.op, l.tipo, l.zona, l.barrio, l.lat ?? null, l.lon ?? null, l.price, l.currency, l.m2, l.m2t, l.dorms, l.cochera, l.status, l.created_at, l.published_at, now(), by);
  db().prepare('DELETE FROM listings WHERE id = ?').run(l.id);
  await deletePhotos([...parseJSON<string[]>(l.photos, []), ...parseJSON<{ u: string }[]>(l.photos_held ?? '[]', []).map((h) => h.u)]).catch(() => null);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + l.id}`);
}
