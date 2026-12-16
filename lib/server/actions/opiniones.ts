'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { db, now } from '../db';
import { currentUser, requireAdmin, tooManyTries } from '../auth';
import { adminInbox, sendLater, SITE } from '../mail';
import { DID, didOf } from '@/lib/opiniones';

const t = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max);
type St = { ok?: boolean; error?: string } | undefined;

/** Alguien deja su opinión de inmoya. Entra pendiente hasta que el super admin la aprueba. */
export async function addSiteReview(_: St, fd: FormData): Promise<St> {
  if (t(fd.get('web'), 10)) return { ok: true }; // campo trampa para robots
  const u = await currentUser();
  const stars = Math.round(Number(fd.get('stars')));
  const did = t(fd.get('did'), 30);
  const name = t(fd.get('name'), 60);
  const contact = t(fd.get('contact'), 120) || u?.email || '';
  const place = t(fd.get('place'), 60);
  const text = t(fd.get('text'), 1500);
  if (!(stars >= 1 && stars <= 5)) return { error: 'Elegí de 1 a 5 estrellas.' };
  if (!DID.some((d) => d.id === did)) return { error: 'Contanos qué hiciste con inmoya.' };
  if (name.length < 2) return { error: 'Poné tu nombre.' };
  if (!/@|\d{6,}/.test(contact)) return { error: 'Dejanos un mail o WhatsApp (no se publica).' };
  if (text.length < 15) return { error: 'Contanos un poco más (al menos 15 letras).' };
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'x';
  if (tooManyTries('opinion:' + ip)) return { error: 'Recibimos varias opiniones seguidas desde acá. Probá más tarde.' };
  const recent = db().prepare('SELECT COUNT(*) n FROM site_reviews WHERE (contact = ? OR (user_id IS NOT NULL AND user_id = ?)) AND ts > ?').get(contact, u?.id ?? 0, now() - 30 * 864e5) as { n: number };
  if (recent.n) return { error: 'Ya recibimos tu opinión este mes. ¡Gracias!' };
  const r = db().prepare('INSERT INTO site_reviews (stars, name, contact, did, place, text, user_id, ts) VALUES (?,?,?,?,?,?,?,?)')
    .run(stars, name, contact, did, place || null, text, u?.id ?? null, now());
  sendLater(adminInbox(), `Nueva opinión de inmoya para revisar (${stars}★)`, {
    title: 'Hay una opinión de inmoya para revisar',
    intro: `${name} (${didOf(did).label.toLowerCase()}) le puso ${stars} ${stars === 1 ? 'estrella' : 'estrellas'} a inmoya:\n\n${text}`,
    button: { label: 'Revisarla', url: `${SITE()}/admin/opiniones` },
    audience: 'negocio',
  }, 'opinion', String(r.lastInsertRowid));
  return { ok: true };
}

/** Super admin: publicar, ocultar, volver a pendiente o borrar. */
export async function moderateSiteReview(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  if (to === 'borrar') db().prepare('DELETE FROM site_reviews WHERE id = ?').run(id);
  else if (to === 'publicada') db().prepare(`UPDATE site_reviews SET status = 'publicada', published_at = COALESCE(published_at, ?) WHERE id = ?`).run(now(), id);
  else if (['oculta', 'pendiente'].includes(to)) db().prepare('UPDATE site_reviews SET status = ? WHERE id = ?').run(to, id);
  revalidatePath('/admin/opiniones');
  revalidatePath('/', 'layout');
}

/** Super admin: respuesta de inmoya, se ve debajo de la opinión. Vacía la borra. */
export async function replySiteReview(fd: FormData) {
  await requireAdmin();
  const reply = t(fd.get('reply'), 600);
  db().prepare('UPDATE site_reviews SET reply = ? WHERE id = ?').run(reply || null, Number(fd.get('id')));
  revalidatePath('/admin/opiniones');
  revalidatePath('/opiniones');
}
