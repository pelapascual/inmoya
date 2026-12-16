'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, now, tx } from '../db';
import { isAdminEmail, requireBusiness } from '../auth';
import { sendAdminInvite } from '../invite';

/**
 * Administradores del negocio. El dueño de la cuenta y cualquier administrador pueden sumar a otras personas por mail;
 * cada una entra con su propio usuario y ve el mismo panel. Al dueño no lo puede quitar nadie; un administrador
 * puede salir solo, y el dueño puede quitar a cualquiera.
 */
const MAX_ADMINS = 10;
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;

const back = (fd: FormData) => (String(fd.get('back') || '') === '/gestion/administradores' ? '/gestion/administradores' : '/panel/administradores');

export async function addBusinessAdmin(fd: FormData) {
  const { user, biz } = await requireBusiness();
  const to = back(fd);
  const email = String(fd.get('email') || '').trim().toLowerCase();
  if (!emailOk(email)) redirect(`${to}?e=mail`);
  const n = (db().prepare('SELECT COUNT(*) n FROM business_admins WHERE business_id = ?').get(biz.id) as { n: number }).n;
  if (n >= MAX_ADMINS) redirect(`${to}?e=max`);
  const existing = db().prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (existing) {
    if (existing.id === biz.owner_id) redirect(`${to}?e=dueno`);
    if (db().prepare('SELECT 1 FROM business_admins WHERE business_id = ? AND user_id = ?').get(biz.id, existing.id)) redirect(`${to}?e=ya`);
    // Cada usuario entra a un solo negocio: si ya tiene el suyo o administra otro, no lo vería.
    if (db().prepare('SELECT 1 FROM businesses WHERE owner_id = ?').get(existing.id) || db().prepare('SELECT 1 FROM business_admins WHERE user_id = ?').get(existing.id)) {
      redirect(`${to}?e=otro`);
    }
  }
  const uid = tx(() => {
    const id = existing
      ? existing.id
      : Number(db().prepare('INSERT INTO users (email, name, pass, role, created_at) VALUES (?,?,NULL,?,?)')
          .run(email, null, isAdminEmail(email) ? 'admin' : 'user', now()).lastInsertRowid);
    db().prepare('INSERT INTO business_admins (business_id, user_id, added_by, created_at) VALUES (?,?,?,?)').run(biz.id, id, user.id, now());
    return id;
  });
  const by = user.name?.trim() || user.email;
  const r = await sendAdminInvite(biz.id, uid, by);
  revalidatePath(to);
  redirect(`${to}?ok=sumado&inv=${r}`);
}

export async function removeBusinessAdmin(fd: FormData) {
  const { user, biz, impersonating } = await requireBusiness();
  const to = back(fd);
  const uid = Number(fd.get('user'));
  const self = uid === user.id;
  // Quita el dueño (o el super admin entrando como el negocio). Un administrador solo puede salir él mismo.
  if (!self && biz.owner_id !== user.id && !impersonating) redirect(`${to}?e=permiso`);
  db().prepare('DELETE FROM business_admins WHERE business_id = ? AND user_id = ?').run(biz.id, uid);
  revalidatePath(to);
  if (self && !impersonating) redirect('/');
  redirect(`${to}?ok=quitado`);
}

export async function resendBusinessAdmin(fd: FormData) {
  const { user, biz } = await requireBusiness();
  const to = back(fd);
  const uid = Number(fd.get('user'));
  if (!db().prepare('SELECT 1 FROM business_admins WHERE business_id = ? AND user_id = ?').get(biz.id, uid)) redirect(to);
  const r = await sendAdminInvite(biz.id, uid, user.name?.trim() || user.email);
  redirect(`${to}?ok=reenviado&inv=${r}`);
}
