'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, now, slugify, tx } from '../db';
import { businessOf, hashPassword, isAdminEmail, requireAdmin, startSession, tooManyTries } from '../auth';
import { KINDS, PLAN_IDS } from '@/lib/plans';
import { ZONES } from '@/lib/data';
import { touchContact } from '../crm';
import { startTrial } from '../gestion';
import { readPassToken, sendInvite, sendPassReset } from '../invite';
import type { FormState } from './auth';

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 120;

/**
 * El super admin crea un negocio a nombre de otro: la cuenta queda sin contraseña (nadie la sabe ni la inventa)
 * y no le llega ningún mail todavía. Cuando está listo, le manda la invitación para que elija su contraseña.
 */
export async function adminCreateBusiness(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const email = String(fd.get('email') || '').trim().toLowerCase();
  const name = String(fd.get('name') || '').trim().slice(0, 80);
  const kind = String(fd.get('kind') || '');
  const plan = String(fd.get('plan') || '');
  const [country, province, region] = String(fd.get('region') || 'ar|mendoza|gran-mendoza').split('|');
  const zones = fd.getAll('zones').map(String).filter((z) => ZONES.some((x) => x.id === z));
  const whatsapp = String(fd.get('whatsapp') || '').replace(/[^\d+]/g, '').slice(0, 20);
  const verified = fd.get('verified') === '1' ? 1 : 0;
  // inmoya Gestión: nada, prueba gratis o de regalo (sin vencimiento; el plazo se cambia en Bonificaciones).
  const gestion = String(fd.get('gestion') || (kind === 'gestion' ? 'prueba' : ''));
  const then = String(fd.get('then') || 'cargar');

  if (name.length < 2) return { error: 'Poné el nombre del negocio.' };
  if (!emailOk(email)) return { error: 'Ese email no parece válido. Es el que va a usar para entrar.' };
  if (!KINDS.some((k) => k.id === kind) && kind !== 'gestion') return { error: 'Elegí qué tipo de negocio es.' };
  if (kind !== 'gestion' && !(PLAN_IDS as string[]).includes(plan)) return { error: 'Elegí un plan.' };
  const existing = db().prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (existing && db().prepare('SELECT 1 FROM businesses WHERE owner_id = ?').get(existing.id)) {
    return { error: 'Ese email ya tiene un negocio. Buscalo en la lista de Negocios.' };
  }
  const reg = db().prepare(
    `SELECT r.id FROM regions r JOIN regions p ON p.id = r.parent_id JOIN regions c ON c.id = p.parent_id
     WHERE r.slug = ? AND p.slug = ? AND c.slug = ?`,
  ).get(region, province, country);
  if (!reg) return { error: 'Elegí dónde trabaja.' };

  const bizId = tx(() => {
    const uid = existing
      ? existing.id
      : Number(db().prepare('INSERT INTO users (email, name, pass, role, created_at) VALUES (?,?,NULL,?,?)')
          .run(email, null, isAdminEmail(email) ? 'admin' : 'user', now()).lastInsertRowid);
    let slug = slugify(name);
    for (let i = 2; db().prepare('SELECT 1 FROM businesses WHERE slug = ?').get(slug); i++) slug = `${slugify(name)}-${i}`;
    const id = Number(db().prepare(
          `INSERT INTO businesses (owner_id, name, slug, kind, country, province, region, zones, whatsapp, email, plan, verified, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(uid, name, slug, kind, country, province, region, JSON.stringify(zones), whatsapp || null, email, kind === 'gestion' ? 'inicial' : plan, verified, now()).lastInsertRowid);
    touchContact({ kind: 'negocio', name, whatsapp: whatsapp || null, email, source: 'alta-admin', businessId: id, consent: false });
    return id;
  });
  if (gestion === 'prueba') startTrial(bizId);
  if (gestion === 'regalo') {
    db().prepare("UPDATE businesses SET gestion_status = 'cortesia', gestion_until = NULL, settings = json_set(COALESCE(NULLIF(settings, ''), '{}'), '$.gbonus', json(?)) WHERE id = ?")
      .run(JSON.stringify({ pct: 100, until: null, note: 'Regalada al crearle la cuenta', at: Date.now() }), bizId);
  }
  revalidatePath('/admin/negocios');

  if (then === 'invitar') {
    const r = await sendInvite(bizId);
    redirect(`/admin/negocios/nuevo?creado=${bizId}&inv=${r}`);
  }
  if (then === 'cargar' && kind === 'gestion') {
    (await cookies()).set('iy_as', String(bizId), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
    redirect(gestion ? '/gestion' : `/admin/negocios/nuevo?creado=${bizId}`);
  }
  if (then === 'cargar') {
    // Entra "como" el negocio, directo a cargar la primera propiedad.
    (await cookies()).set('iy_as', String(bizId), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
    redirect('/panel/propiedades/nueva');
  }
  redirect(`/admin/negocios/nuevo?creado=${bizId}`);
}

/** Manda (o vuelve a mandar) el mail "Activá tu cuenta / Elegí tu contraseña". */
export async function adminSendInvite(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const r = await sendInvite(id);
  revalidatePath('/admin/negocios');
  const back = String(fd.get('back') || '');
  redirect(`${back === 'nuevo' ? `/admin/negocios/nuevo?creado=${id}&` : '/admin/negocios?'}inv=${r}&b=${id}`);
}

/** Desde el link del mail: elige la contraseña, entra y va a su panel. */
export async function choosePassword(_: FormState, fd: FormData): Promise<FormState> {
  const u = readPassToken(String(fd.get('t') || ''));
  if (!u) return { error: 'Este link ya se usó o venció. Pedí uno nuevo desde "Me olvidé la contraseña".' };
  const pass = String(fd.get('password') || '');
  if (pass.length < 8) return { error: 'La contraseña tiene que tener al menos 8 caracteres.' };
  if (pass !== String(fd.get('password2') || '')) return { error: 'Las dos contraseñas no coinciden.' };
  db().prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(pass), u.id);
  // Cierra las sesiones que hubiera (por si alguien más tenía la cuenta abierta) y abre una nueva.
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
  await startSession(u.id);
  const b = businessOf(u.id);
  redirect(b?.kind === 'gestion' ? '/gestion?ok=bienvenida' : b ? '/panel?bienvenida=1' : '/');
}

/** "Me olvidé la contraseña": siempre responde lo mismo, exista o no la cuenta. */
export async function forgotPassword(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase();
  if (!emailOk(email)) return { error: 'Ese email no parece válido.' };
  if (tooManyTries('clave:' + email)) return { error: 'Ya te mandamos varios. Esperá 15 minutos y revisá tu casilla (y el spam).' };
  await sendPassReset(email);
  return { ok: `Si ${email} tiene una cuenta en inmoya, te llega un mail con un link para elegir una contraseña nueva. Revisá también el spam.` };
}
