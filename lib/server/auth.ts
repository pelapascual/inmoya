import 'server-only';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, now } from './db';

export interface User { id: number; email: string; name: string | null; role: string }
export interface Business {
  id: number; owner_id: number; name: string; slug: string; kind: string; country: string; province: string; region: string;
  zones: string; whatsapp: string | null; email: string | null; instagram: string | null; website: string | null; about: string | null;
  logo: string | null; cuit: string | null; matricula: string | null; plan: string; verified: number; status: string; settings: string; created_at: number;
  import_off?: number;
}

const COOKIE = 'iy_s';
const DAYS = 30;
const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export function checkPassword(pw: string, stored: string | null) {
  if (!stored) return false;
  const [, salt, key] = stored.split('$');
  if (!salt || !key) return false;
  const k = crypto.scryptSync(pw, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(k, Buffer.from(key, 'hex'));
}

/**
 * Super admin: los mails de ADMIN_EMAILS (separados por coma) y, siempre, la dueña/dueño del sitio.
 * El mail fijo va como huella (sha256) y no en texto, porque el repositorio es público.
 */
/**
 * Contraseña temporal de la dueña/dueño (solo su huella scrypt, nunca el texto). Sirve para el primer ingreso
 * y deja de valer apenas se cambia la contraseña (setting owner_temp_done).
 */
export const OWNER_TEMP_PASS = 'scrypt$0df8e9f9b4736e8bd6137f1040106e65$1ee0d3d09e4386f17b96255780f99fa818416f75bdbd50f16205ece8cc1f36bdc052d58806d48f8af78a5361b7725357437b6511ef5a4ceb7ffcbafc783eca1b';
export const isOwnerEmail = (email: string) => OWNER_HASHES.includes(crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex'));
const OWNER_HASHES = ['53cfc1bbd9410ef9d1ffb7082d2a4a8870016d8b4e3a78d5109ea7a9a2623962'];
export const isAdminEmail = (email: string) => {
  const e = email.trim().toLowerCase();
  if (OWNER_HASHES.includes(crypto.createHash('sha256').update(e).digest('hex'))) return true;
  return (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(e);
};

export async function startSession(userId: number) {
  const token = crypto.randomBytes(32).toString('base64url');
  db().prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), userId, now() + DAYS * 864e5);
  db().prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: DAYS * 86400,
    secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== '1',
  });
}

export async function endSession() {
  const c = await cookies();
  const t = c.get(COOKIE)?.value;
  if (t) db().prepare('DELETE FROM sessions WHERE token = ?').run(sha(t));
  c.delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const u = db()
    .prepare('SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?')
    .get(sha(t), now()) as User | undefined;
  if (!u) return null;
  if (u.role !== 'admin' && isAdminEmail(u.email)) {
    db().prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(u.id);
    u.role = 'admin';
  }
  return u;
}

/** El negocio de la cuenta: el suyo propio o, si no tiene, el que administra junto con el dueño (tabla business_admins). */
export const businessOf = (userId: number) =>
  (db().prepare(
    `SELECT * FROM businesses WHERE owner_id = ? OR id IN (SELECT business_id FROM business_admins WHERE user_id = ?)
     ORDER BY owner_id = ? DESC, id LIMIT 1`,
  ).get(userId, userId, userId) as Business | undefined) ?? null;

export async function requireUser() {
  const u = await currentUser();
  if (!u) redirect('/entrar');
  return u;
}

export async function requireBusiness(noBiz = '/sumate') {
  const u = await requireUser();
  // Un super admin puede entrar "como" un negocio para ayudarlo (cookie iy_as).
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    if (as) {
      const b = db().prepare('SELECT * FROM businesses WHERE id = ?').get(as) as Business | undefined;
      if (b) return { user: u, biz: b, impersonating: true };
    }
  }
  const b = businessOf(u.id);
  if (!b) redirect(noBiz);
  return { user: u, biz: b, impersonating: false };
}

export async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== 'admin') redirect('/panel');
  return u;
}

// Freno simple a los intentos de contraseña: 8 por mail cada 15 minutos.
const tries = new Map<string, { n: number; t: number }>();
export function tooManyTries(key: string) {
  const r = tries.get(key);
  const t = Date.now();
  if (!r || t - r.t > 15 * 60e3) {
    tries.set(key, { n: 1, t });
    return false;
  }
  r.n++;
  return r.n > 8;
}
export const clearTries = (key: string) => tries.delete(key);

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
