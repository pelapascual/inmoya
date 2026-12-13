'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, now, tx } from '../db';
import { requireAdmin } from '../auth';
import { PUBLIC_OFFSET } from '../listings';
import { ORDER, logFeatured } from '../featured';

const DAY = 864e5;
// Vuelve a donde estaba: /admin/destacados o la pestaña Destacadas de Todo lo publicado.
const done = (fd: FormData, ok: string) => {
  revalidatePath('/admin/destacados');
  revalidatePath('/admin/publicado');
  revalidatePath('/', 'layout');
  const back = String(fd.get('back') || '');
  if (/^\/admin\/(publicado|destacados)(\?[\w=&%.+-]*)?$/.test(back)) {
    const u = new URL(back, 'http://x');
    u.searchParams.set('ok', ok);
    redirect(u.pathname + u.search);
  }
  redirect(`/admin/destacados?ok=${ok}`);
};

// Acepta el número interno o el que se ve en el sitio (10000 y pico).
const listingId = (v: FormDataEntryValue | null) => {
  const n = Number(String(v ?? '').replace(/\D/g, ''));
  return n >= PUBLIC_OFFSET ? n - PUBLIC_OFFSET : n;
};

/** Destaca una propiedad o le suma días (si ya estaba destacada, se suman al vencimiento actual). */
export async function addFeatured(fd: FormData) {
  const u = await requireAdmin();
  const id = listingId(fd.get('id'));
  const days = Math.min(365, Math.max(1, Number(fd.get('days')) || 30));
  const l = db().prepare('SELECT featured_until, status FROM listings WHERE id = ?').get(id) as { featured_until: number | null; status: string } | undefined;
  if (!l) done(fd, 'no-existe');
  if (!['activa', 'reservada'].includes(l!.status)) done(fd, 'no-publicada');
  const t = now();
  const was = (l!.featured_until ?? 0) > t;
  const until = Math.max(t, l!.featured_until ?? 0) + days * DAY;
  db().prepare('UPDATE listings SET featured_until = ? WHERE id = ?').run(until, id);
  logFeatured(id, was ? 'extension' : 'alta', 'admin', until, u.email);
  done(fd, was ? 'extendido' : 'destacado');
}

/** Cambia la fecha de vencimiento a una exacta. */
export async function setFeaturedUntil(fd: FormData) {
  const u = await requireAdmin();
  const id = listingId(fd.get('id'));
  const d = String(fd.get('until') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) done(fd, 'fecha');
  const until = new Date(`${d}T23:59:00-03:00`).getTime();
  if (until <= now()) done(fd, 'fecha');
  db().prepare('UPDATE listings SET featured_until = ? WHERE id = ?').run(until, id);
  logFeatured(id, 'extension', 'admin', until, u.email);
  done(fd, 'fecha-ok');
}

export async function removeFeatured(fd: FormData) {
  const u = await requireAdmin();
  const id = listingId(fd.get('id'));
  db().prepare('UPDATE listings SET featured_until = ?, featured_pos = NULL WHERE id = ?').run(now() - 1, id);
  logFeatured(id, 'quita', 'admin', null, u.email);
  done(fd, 'quitado');
}

/** Sube o baja un destacado en el orden de la portada. */
export async function moveFeatured(fd: FormData) {
  await requireAdmin();
  const id = listingId(fd.get('id'));
  const dir = fd.get('dir') === 'up' ? -1 : 1;
  tx(() => {
    const ids = (db().prepare(`SELECT l.id FROM listings l WHERE l.featured_until > ? ${ORDER}`).all(now()) as { id: number }[]).map((r) => r.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    const st = db().prepare('UPDATE listings SET featured_pos = ? WHERE id = ?');
    ids.forEach((x, k) => st.run(k + 1, x));
  });
  done(fd, 'orden');
}
