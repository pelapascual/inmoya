'use server';
import { revalidatePath } from 'next/cache';
import { db, now } from '../db';
import { requireAdmin, requireBusiness } from '../auth';
import { PUBLIC_OFFSET } from '../listings';
import { adminInbox, sendLater, SITE } from '../mail';

const t = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max);

/** Alguien deja su opinión de una propiedad. Entra pendiente hasta que la aprobamos. */
export async function addReview(_: { ok?: boolean; error?: string } | undefined, fd: FormData): Promise<{ ok?: boolean; error?: string }> {
  if (t(fd.get('web'), 10)) return { ok: true }; // campo trampa para robots
  const pid = Number(fd.get('prop')) - PUBLIC_OFFSET;
  const stars = Math.round(Number(fd.get('stars')));
  const name = t(fd.get('name'), 60);
  const contact = t(fd.get('contact'), 120);
  const text = t(fd.get('text'), 1200);
  if (!(stars >= 1 && stars <= 5)) return { error: 'Elegí de 1 a 5 estrellas.' };
  if (name.length < 2) return { error: 'Poné tu nombre.' };
  if (!/@|\d{6,}/.test(contact)) return { error: 'Dejanos un mail o WhatsApp (no se publica).' };
  if (text.length < 10) return { error: 'Contanos un poco más (al menos 10 letras).' };
  const l = db().prepare(`SELECT id, business_id, title FROM listings WHERE id = ? AND status IN ('activa','reservada')`).get(pid) as { id: number; business_id: number; title: string | null } | undefined;
  if (!l) return { error: 'No encontramos esa propiedad.' };
  const recent = db().prepare('SELECT COUNT(*) n FROM reviews WHERE listing_id = ? AND contact = ? AND ts > ?').get(l.id, contact, now() - 864e5) as { n: number };
  if (recent.n) return { error: 'Ya recibimos tu opinión de esta propiedad. ¡Gracias!' };
  const r = db().prepare('INSERT INTO reviews (listing_id, business_id, stars, name, contact, text, ts) VALUES (?,?,?,?,?,?,?)').run(l.id, l.business_id, stars, name, contact, text, now());
  sendLater(adminInbox(), `Nueva opinión para revisar (${stars}★)`, {
    title: 'Hay una opinión nueva para revisar',
    intro: `${name} le puso ${stars} ${stars === 1 ? 'estrella' : 'estrellas'} a "${l.title ?? 'una propiedad'}":\n\n${text}`,
    button: { label: 'Revisarla', url: `${SITE()}/admin/resenas` },
    audience: 'negocio',
  }, 'resena', String(r.lastInsertRowid));
  return { ok: true };
}

/** Super admin: publicar, ocultar o borrar. */
export async function moderateReview(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  if (to === 'borrar') db().prepare('DELETE FROM reviews WHERE id = ?').run(id);
  else if (['publicada', 'oculta', 'pendiente'].includes(to)) db().prepare('UPDATE reviews SET status = ? WHERE id = ?').run(to, id);
  revalidatePath('/admin/resenas');
  revalidatePath('/', 'layout');
}

/** El negocio responde una opinión publicada (se ve debajo). */
export async function replyReview(fd: FormData) {
  const { biz } = await requireBusiness();
  const id = Number(fd.get('id'));
  const reply = t(fd.get('reply'), 600);
  db().prepare('UPDATE reviews SET reply = ? WHERE id = ? AND business_id = ?').run(reply || null, id, biz.id);
  revalidatePath('/panel/resenas');
}
