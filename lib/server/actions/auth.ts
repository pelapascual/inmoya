'use server';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { db, now, slugify, tx } from '../db';
import { businessOf, checkPassword, clearTries, currentUser, endSession, hashPassword, isAdminEmail, startSession, tooManyTries } from '../auth';
import { KINDS } from '@/lib/plans';
import { touchContact } from '../crm';
import { ZONES } from '@/lib/data';

export type FormState = { error?: string; ok?: string } | undefined;

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;
const safeNext = (n: unknown) => (typeof n === 'string' && /^\/(panel|admin|sumate)(\/|$|\?)/.test(n) ? n : null);

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const pass = String(fd.get('password') || '');
  if (!emailOk(email) || !pass) return { error: 'Revisá el email y la contraseña.' };
  if (tooManyTries(email)) return { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' };
  const u = db().prepare('SELECT id, pass, role FROM users WHERE email = ?').get(email) as { id: number; pass: string | null; role: string } | undefined;
  if (!u || !checkPassword(pass, u.pass)) return { error: 'El email o la contraseña no coinciden.' };
  clearTries(email);
  await startSession(u.id);
  const next = safeNext(fd.get('next'));
  if (next) redirect(next);
  redirect(u.role === 'admin' || isAdminEmail(email) ? (businessOf(u.id) ? '/panel' : '/admin') : '/panel');
}

export async function logout() {
  await endSession();
  (await cookies()).delete('iy_as');
  redirect('/');
}

/** Alta en un paso: cuenta (si hace falta) + negocio. */
export async function signup(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const pass = String(fd.get('password') || '');
  const name = String(fd.get('name') || '').trim().slice(0, 80);
  const kind = String(fd.get('kind') || '');
  const [country, province, region] = String(fd.get('region') || 'ar|mendoza|gran-mendoza').split('|');
  const zones = fd.getAll('zones').map(String).filter((z) => ZONES.some((x) => x.id === z));
  const whatsapp = String(fd.get('whatsapp') || '').replace(/[^\d+]/g, '').slice(0, 20);
  if (!me) {
    if (!emailOk(email)) return { error: 'Ese email no parece válido.' };
    if (pass.length < 8) return { error: 'La contraseña tiene que tener al menos 8 caracteres.' };
    if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return { error: 'Ya hay una cuenta con ese email. Entrá desde "Ingresar".' };
  } else if (businessOf(me.id)) {
    redirect('/panel');
  }
  if (name.length < 2) return { error: 'Poné el nombre de tu negocio.' };
  if (!KINDS.some((k) => k.id === kind)) return { error: 'Elegí qué tipo de negocio sos.' };
  const reg = db().prepare(
    `SELECT r.id FROM regions r JOIN regions p ON p.id = r.parent_id JOIN regions c ON c.id = p.parent_id
     WHERE r.slug = ? AND p.slug = ? AND c.slug = ? AND r.status != 'pausada'`,
  ).get(region, province, country);
  if (!reg) return { error: 'Elegí dónde trabajás.' };

  const userId = tx(() => {
    const uid = me
      ? me.id
      : Number(
          db().prepare('INSERT INTO users (email, name, pass, role, created_at) VALUES (?,?,?,?,?)')
            .run(email, null, hashPassword(pass), isAdminEmail(email) ? 'admin' : 'user', now()).lastInsertRowid,
        );
    let slug = slugify(name);
    for (let i = 2; db().prepare('SELECT 1 FROM businesses WHERE slug = ?').get(slug); i++) slug = `${slugify(name)}-${i}`;
    const bizId = Number(db().prepare(
      `INSERT INTO businesses (owner_id, name, slug, kind, country, province, region, zones, whatsapp, email, plan, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(uid, name, slug, kind, country, province, region, JSON.stringify(zones), whatsapp || null, me?.email ?? email, kind === 'inmobiliaria' ? 'inicial' : kind === 'particular' ? 'particular' : 'servicios', now()).lastInsertRowid);
    touchContact({ kind: 'negocio', name, whatsapp: whatsapp || null, email: me?.email ?? email, source: 'alta', businessId: bizId, consent: true });
    return uid;
  });
  if (!me) await startSession(userId);
  redirect('/panel?bienvenida=1');
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect('/entrar');
  const cur = String(fd.get('current') || '');
  const next = String(fd.get('next') || '');
  const row = db().prepare('SELECT pass FROM users WHERE id = ?').get(me.id) as { pass: string | null };
  if (row.pass && !checkPassword(cur, row.pass)) return { error: 'La contraseña actual no coincide.' };
  if (next.length < 8) return { error: 'La nueva tiene que tener al menos 8 caracteres.' };
  db().prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(next), me.id);
  return { ok: 'Contraseña cambiada.' };
}
