import 'server-only';
import crypto from 'node:crypto';
import { db, getSetting, now, setSetting } from './db';
import { SITE, mailReady, sendMail } from './mail';

/**
 * Links para elegir contraseña (invitación de una cuenta que creó el super admin, o "me olvidé la contraseña").
 * No guardan nada en la base: el link va firmado con una clave del sitio y con la contraseña actual de la cuenta,
 * así deja de valer apenas la persona elige una contraseña nueva (sirve una sola vez) o cuando vence.
 */
const DAY = 864e5;
export const INVITE_DAYS = 7;

function secret() {
  let s = getSetting<string>('pass_link_secret', '');
  if (!s) { s = crypto.randomBytes(32).toString('hex'); setSetting('pass_link_secret', s); }
  return s;
}

const sign = (uid: number, exp: number, pass: string | null) =>
  crypto.createHmac('sha256', secret()).update(`clave:${uid}:${exp}:${pass ?? ''}`).digest('base64url').slice(0, 32);

function passLink(uid: number, days: number) {
  const row = db().prepare('SELECT pass FROM users WHERE id = ?').get(uid) as { pass: string | null } | undefined;
  if (!row) return null;
  const exp = now() + days * DAY;
  return `${SITE()}/elegir-clave?t=${uid}.${exp.toString(36)}.${sign(uid, exp, row.pass)}`;
}

/** Devuelve la cuenta del link si todavía vale (no venció y no se usó). */
export function readPassToken(t: string) {
  const [a, b, sig] = String(t || '').split('.');
  const uid = Number(a);
  const exp = parseInt(b || '', 36);
  if (!uid || !exp || !sig || exp < now()) return null;
  const u = db().prepare('SELECT id, email, pass FROM users WHERE id = ?').get(uid) as { id: number; email: string; pass: string | null } | undefined;
  if (!u) return null;
  const good = sign(uid, exp, u.pass);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  return { id: u.id, email: u.email, hasPass: !!u.pass };
}

export type InviteResult = 'enviado' | 'sin-mail' | 'error';

/** Mail "Activá tu cuenta": lo manda el super admin cuando el negocio ya está listo (con propiedades cargadas, si quiere). */
export async function sendInvite(bizId: number): Promise<InviteResult> {
  const b = db().prepare('SELECT b.id, b.name, b.kind, b.owner_id, u.email FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = ?')
    .get(bizId) as { id: number; name: string; kind: string; owner_id: number; email: string } | undefined;
  if (!b) return 'error';
  const url = passLink(b.owner_id, INVITE_DAYS);
  if (!url) return 'error';
  const props = (db().prepare("SELECT COUNT(*) n FROM listings WHERE business_id = ? AND status IN ('activa','revision','reservada')").get(b.id) as { n: number }).n;
  const gestion = b.kind === 'gestion';
  const ok = await sendMail(b.email, `Activá tu cuenta de inmoya, ${b.name}`, {
    title: 'Activá tu cuenta y elegí tu contraseña',
    intro: `¡Hola! Te creamos la cuenta de ${b.name} en inmoya${props ? ` y ya te dejamos ${props === 1 ? '1 propiedad publicada' : `${props} propiedades publicadas`}` : ''}.\n\nPara entrar, elegí tu contraseña con el botón de abajo. Después vas a poder ${gestion ? 'administrar tus alquileres' : 'cargar y editar tus propiedades, ver quién mira cada aviso y responder consultas'} desde tu panel.\n\nTu usuario es este mismo mail: ${b.email}`,
    button: { label: 'Elegir mi contraseña', url },
    extra: `El link vale por ${INVITE_DAYS} días y sirve una sola vez. Si vence, escribinos y te mandamos otro.`,
    audience: 'negocio',
  }, 'invitacion', `${b.id}:${now()}`); // ref distinto cada vez: se puede reenviar
  if (ok) return 'enviado';
  return mailReady() ? 'error' : 'sin-mail';
}

/**
 * Mail a quien sumaron como administrador de un negocio. Si todavía no tiene contraseña, el botón lleva a elegirla
 * (vale 7 días); si ya tiene cuenta, lleva a Ingresar.
 */
export async function sendAdminInvite(bizId: number, userId: number, by: string): Promise<InviteResult> {
  const b = db().prepare('SELECT name, kind FROM businesses WHERE id = ?').get(bizId) as { name: string; kind: string } | undefined;
  const u = db().prepare('SELECT email, pass, google_sub FROM users WHERE id = ?').get(userId) as { email: string; pass: string | null; google_sub: string | null } | undefined;
  if (!b || !u) return 'error';
  const nueva = !u.pass && !u.google_sub;
  const url = nueva ? passLink(userId, INVITE_DAYS) : `${SITE()}/entrar`;
  if (!url) return 'error';
  const que = b.kind === 'gestion' ? 'administrar sus alquileres' : 'cargar propiedades, responder consultas y ver las estadísticas';
  const ok = await sendMail(u.email, `Te sumaron como administrador de ${b.name} en inmoya`, {
    title: `Ya podés administrar ${b.name}`,
    intro: `¡Hola! ${by} te sumó como administrador de ${b.name} en inmoya. Desde ahora podés ${que}, con tu propio usuario.\n\nTu usuario es este mismo mail: ${u.email}`,
    button: nueva ? { label: 'Elegir mi contraseña', url } : { label: 'Entrar a inmoya', url },
    extra: nueva ? `El link vale por ${INVITE_DAYS} días y sirve una sola vez. Si vence, pedile que te lo reenvíe.` : 'Entrás con tu mail y la contraseña que ya usás en inmoya.',
    audience: 'negocio',
  }, 'invitacion-admin', `${bizId}:${userId}:${now()}`);
  if (ok) return 'enviado';
  return mailReady() ? 'error' : 'sin-mail';
}

/** Mail "Elegí una contraseña nueva" para quien se la olvidó. No dice si el mail existe o no. */
export async function sendPassReset(email: string) {
  const u = db().prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: number } | undefined;
  if (!u) return;
  const url = passLink(u.id, 1);
  if (!url) return;
  await sendMail(email, 'Elegí una contraseña nueva para inmoya', {
    title: 'Elegí una contraseña nueva',
    intro: 'Nos pediste cambiar la contraseña de tu cuenta de inmoya. Tocá el botón y elegí una nueva.',
    button: { label: 'Elegir contraseña nueva', url },
    extra: 'El link vale por 24 horas y sirve una sola vez. Si no lo pediste vos, ignorá este mail: tu contraseña sigue igual.',
    audience: 'negocio',
  }, 'clave');
}

/** Última invitación de cada negocio, para mostrar "Invitación enviada el …" en el admin. */
export function invitesByBiz() {
  const rows = db().prepare("SELECT ref, ts, status FROM mail_log WHERE kind = 'invitacion' ORDER BY id").all() as { ref: string; ts: number; status: string }[];
  const m = new Map<number, { ts: number; status: string; sent: number }>();
  for (const r of rows) {
    const id = Number(String(r.ref).split(':')[0]);
    const prev = m.get(id);
    m.set(id, { ts: r.ts, status: r.status, sent: (prev?.sent ?? 0) + (r.status === 'enviado' ? 1 : 0) });
  }
  return m;
}

/** Aviso que ve el super admin después de mandar una invitación. */
export const INV_MSG: Record<string, [string, string]> = {
  enviado: ['okmsg', `Listo, le mandamos la invitación. El link para elegir su contraseña vale ${INVITE_DAYS} días.`],
  'sin-mail': ['err', 'No se mandó: falta configurar el correo del sitio (SMTP_PASS). Quedó anotado en Mails.'],
  error: ['err', 'No se pudo mandar la invitación. Mirá el detalle en Mails y probá de nuevo.'],
};
