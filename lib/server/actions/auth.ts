'use server';
import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { db, getSetting, now, setSetting, slugify, tx } from '../db';
import { OWNER_TEMP_PASS, businessOf, checkPassword, clearTries, currentUser, endSession, hashPassword, isAdminEmail, isOwnerEmail, startSession, tooManyTries } from '../auth';
import { KINDS } from '@/lib/plans';
import { touchContact } from '../crm';
import { mailSignup } from '../notify';
import { startTrial } from '../gestion';
import { ZONES } from '@/lib/data';

export type FormState = { error?: string; ok?: string } | undefined;

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;
const safeNext = (n: unknown) => (typeof n === 'string' && /^\/(panel|admin|sumate|gestion)(\/|$|\?)/.test(n) ? n : null);

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const pass = String(fd.get('password') || '');
  if (!emailOk(email) || !pass) return { error: 'Revisá el email y la contraseña.' };
  if (tooManyTries(email)) return { error: 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.' };
  let u = db().prepare('SELECT id, pass, role FROM users WHERE email = ?').get(email) as { id: number; pass: string | null; role: string } | undefined;
  // Primer ingreso de la dueña/dueño con la contraseña temporal: crea la cuenta si no existe y pide cambiarla.
  const temp = isOwnerEmail(email) && getSetting<string>('owner_temp_done', '') !== '1' && checkPassword(pass, OWNER_TEMP_PASS);
  if (temp && !u) {
    const id = Number(db().prepare("INSERT INTO users (email, name, pass, role, created_at) VALUES (?, NULL, NULL, 'admin', ?)").run(email, now()).lastInsertRowid);
    u = { id, pass: null, role: 'admin' };
  }
  if (!u || !(temp || checkPassword(pass, u.pass))) return { error: 'El email o la contraseña no coinciden.' };
  clearTries(email);
  await startSession(u.id);
  if (temp) redirect('/admin/clave');
  const next = safeNext(fd.get('next'));
  if (next) redirect(next);
  const b = businessOf(u.id);
  if (b?.kind === 'gestion') redirect('/gestion');
  redirect(u.role === 'admin' || isAdminEmail(email) ? (b ? '/panel' : '/admin') : '/panel');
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
    return { uid, bizId };
  });
  mailSignup(userId.bizId);
  if (!me) await startSession(userId.uid);
  const op = String(fd.get('op') || '');
  redirect(fd.get('ir') === 'importar' ? '/panel/importar' : op === 'venta' || op === 'alquiler' || op === 'temporario' ? `/panel/propiedades/nueva?op=${op}` : '/panel?bienvenida=1');
}

export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!me) redirect('/entrar');
  const cur = String(fd.get('current') || '');
  const next = String(fd.get('next') || '');
  const row = db().prepare('SELECT pass FROM users WHERE id = ?').get(me.id) as { pass: string | null };
  const tempOk = isOwnerEmail(me.email) && getSetting<string>('owner_temp_done', '') !== '1' && checkPassword(cur, OWNER_TEMP_PASS);
  if (row.pass && !tempOk && !checkPassword(cur, row.pass)) return { error: 'La contraseña actual no coincide.' };
  if (next.length < 8) return { error: 'La nueva tiene que tener al menos 8 caracteres.' };
  db().prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(next), me.id);
  if (isOwnerEmail(me.email)) setSetting('owner_temp_done', '1'); // la temporal deja de valer
  return { ok: 'Contraseña cambiada.' };
}

/**
 * Alta de inmoya Gestión, aparte de Negocios: crea la cuenta (si hace falta) y una cuenta de administración
 * (kind 'gestion', no publica ni aparece en el sitio) y arranca la prueba gratis. Si ya tiene negocio, solo prende la prueba.
 */
export async function signupGestion(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentUser();
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const pass = String(fd.get('password') || '');
  const name = String(fd.get('name') || '').trim().slice(0, 80);
  const whatsapp = String(fd.get('whatsapp') || '').replace(/[^\d+]/g, '').slice(0, 20);
  if (me) {
    const b = businessOf(me.id);
    if (b) {
      startTrial(b.id);
      redirect('/gestion?ok=bienvenida');
    }
  } else {
    if (!emailOk(email)) return { error: 'Ese email no parece válido.' };
    if (pass.length < 8) return { error: 'La contraseña tiene que tener al menos 8 caracteres.' };
    if (db().prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return { error: 'Ya hay una cuenta con ese email. Entrá con tu contraseña y activá Gestión desde ahí.' };
  }
  if (name.length < 2) return { error: 'Poné tu nombre o el de tu administración.' };
  const ids = tx(() => {
    const uid = me
      ? me.id
      : Number(db().prepare('INSERT INTO users (email, name, pass, role, created_at) VALUES (?,?,?,?,?)').run(email, null, hashPassword(pass), isAdminEmail(email) ? 'admin' : 'user', now()).lastInsertRowid);
    let slug = slugify(name);
    for (let i = 2; db().prepare('SELECT 1 FROM businesses WHERE slug = ?').get(slug); i++) slug = `${slugify(name)}-${i}`;
    const bizId = Number(db().prepare(
      `INSERT INTO businesses (owner_id, name, slug, kind, whatsapp, email, plan, created_at) VALUES (?,?,?,'gestion',?,?,'inicial',?)`,
    ).run(uid, name, slug, whatsapp || null, me?.email ?? email, now()).lastInsertRowid);
    touchContact({ kind: 'negocio', name, whatsapp: whatsapp || null, email: me?.email ?? email, source: 'alta-gestion', businessId: bizId, consent: true });
    return { uid, bizId };
  });
  startTrial(ids.bizId);
  mailSignup(ids.bizId);
  if (!me) await startSession(ids.uid);
  redirect('/gestion?ok=bienvenida');
}
