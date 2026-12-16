import 'server-only';
import { db, getSetting, now, setSetting, tx } from './db';
import { PUBLIC_OFFSET } from './listings';

// CRM central: una ficha por persona o negocio, armada sola con todo lo que pasa en el sitio
// (consultas, alertas, altas, pagos). Se identifica por WhatsApp o email.

export type Contact = {
  id: number; key: string; kind: 'cliente' | 'negocio'; name: string | null; whatsapp: string | null; email: string | null;
  stage: string; tags: string; notes: string | null; business_id: number | null; sources: string; city: string | null; consent: number; extra?: string;
  first_at: number; last_at: number;
};

export const STAGES: [string, string][] = [
  ['nuevo', 'Nuevo'], ['contactado', 'Contactado'], ['interesado', 'Interesado'], ['cliente', 'Cliente'], ['perdido', 'No avanzó'],
];

export const phoneDigits = (s: string | null | undefined) => {
  let d = (s ?? '').replace(/\D/g, '');
  if (d.startsWith('549')) d = d.slice(3);
  else if (d.startsWith('54')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return d.length >= 8 ? d.slice(-10) : '';
};
const isEmail = (s: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s);

/** Crea o actualiza la ficha de alguien. contact puede ser un teléfono o un email. */
export function touchContact(c: { kind?: 'cliente' | 'negocio'; name?: string | null; whatsapp?: string | null; email?: string | null; contact?: string | null; source: string; businessId?: number | null; city?: string | null; consent?: boolean; at?: number }) {
  let wa = c.whatsapp ?? null;
  let email = c.email?.toLowerCase() ?? null;
  if (c.contact) {
    if (isEmail(c.contact.trim())) email = email ?? c.contact.trim().toLowerCase();
    else if (phoneDigits(c.contact)) wa = wa ?? c.contact;
  }
  const pd = phoneDigits(wa);
  const keys = [pd && 'tel:' + pd, email && isEmail(email) && 'mail:' + email].filter(Boolean) as string[];
  if (!keys.length) return 0;
  const t = c.at ?? now();
  const ex = (db().prepare(`SELECT * FROM contacts WHERE key IN (${keys.map(() => '?').join(',')}) OR (email IS NOT NULL AND email = ?) LIMIT 1`).get(...keys, email ?? '-') as Contact | undefined)
    ?? (pd ? (db().prepare('SELECT * FROM contacts WHERE whatsapp IS NOT NULL').all() as unknown as Contact[]).find((x) => phoneDigits(x.whatsapp) === pd) : undefined);
  if (ex) {
    const sources: string[] = JSON.parse(ex.sources);
    if (!sources.includes(c.source)) sources.push(c.source);
    db().prepare(
      `UPDATE contacts SET name = COALESCE(name, ?), whatsapp = COALESCE(whatsapp, ?), email = COALESCE(email, ?), sources = ?,
         kind = CASE WHEN ? = 'negocio' THEN 'negocio' ELSE kind END, business_id = COALESCE(business_id, ?), city = COALESCE(city, ?),
         consent = MAX(consent, ?), last_at = MAX(last_at, ?), first_at = MIN(first_at, ?) WHERE id = ?`,
    ).run(c.name || null, wa, email, JSON.stringify(sources), c.kind ?? 'cliente', c.businessId ?? null, c.city ?? null, c.consent ? 1 : 0, t, t, ex.id);
    return ex.id;
  }
  return Number(db().prepare(
    `INSERT INTO contacts (key, kind, name, whatsapp, email, business_id, sources, city, consent, first_at, last_at, stage) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(keys[0], c.kind ?? 'cliente', c.name || null, wa, email, c.businessId ?? null, JSON.stringify([c.source]), c.city ?? null, c.consent ? 1 : 0, t, t, c.kind === 'negocio' ? 'cliente' : 'nuevo').lastInsertRowid);
}

/** Primera vez: arma el CRM con todo lo que ya había (negocios, consultas y alertas). */
export function backfill() {
  if (getSetting<number>('crm_backfill', 0) >= 1) return backfillUsers();
  tx(() => {
    for (const b of db().prepare('SELECT b.id, b.name, b.whatsapp, b.created_at, u.email FROM businesses b JOIN users u ON u.id = b.owner_id').all() as { id: number; name: string; whatsapp: string | null; created_at: number; email: string }[])
      touchContact({ kind: 'negocio', name: b.name, whatsapp: b.whatsapp, email: b.email, source: 'alta', businessId: b.id, at: b.created_at, consent: true });
    for (const l of db().prepare('SELECT name, contact, ts FROM leads').all() as { name: string; contact: string; ts: number }[])
      touchContact({ name: l.name, contact: l.contact, source: 'consulta', at: l.ts });
    for (const a of db().prepare('SELECT name, whatsapp, email, city, created_at FROM alerts').all() as { name: string | null; whatsapp: string | null; email: string | null; city: string | null; created_at: number }[])
      touchContact({ name: a.name, whatsapp: a.whatsapp, email: a.email, city: a.city, source: 'alerta', consent: true, at: a.created_at });
  });
  setSetting('crm_backfill', 1);
  backfillUsers();
}

/** Segunda pasada: suma a quienes se registraron en el sitio (con Google o mail) y todavía no tienen ficha. */
function backfillUsers() {
  if (getSetting<number>('crm_backfill', 0) >= 2) return;
  tx(() => {
    for (const u of db().prepare("SELECT u.email, u.name, u.created_at FROM users u WHERE u.role != 'admin' AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.owner_id = u.id) AND NOT EXISTS (SELECT 1 FROM business_admins a WHERE a.user_id = u.id)").all() as { email: string; name: string | null; created_at: number }[])
      touchContact({ name: u.name, email: u.email, source: 'registro', at: u.created_at });
  });
  setSetting('crm_backfill', 2);
}

/** Qué es cada ficha, para mostrarla bien diferenciada. */
export type Segment = 'negocio' | 'busca' | 'registrado';
export const SEGMENTS: [Segment, string][] = [['negocio', 'Negocio'], ['busca', 'Busca propiedad'], ['registrado', 'Registrado']];
const SEARCH_SOURCES = ['consulta', 'alerta', 'favorito'];
export function segmentOf(c: Pick<Contact, 'kind' | 'sources'>): Segment {
  if (c.kind === 'negocio') return 'negocio';
  const s: string[] = JSON.parse(c.sources);
  if (s.includes('registro') && !s.some((x) => SEARCH_SOURCES.includes(x))) return 'registrado';
  return 'busca';
}

export type TimelineItem = { ts: number; kind: string; text: string; href?: string };

/** Todo lo que hizo esta persona o negocio, de lo más nuevo a lo más viejo. */
export function timeline(c: Contact): TimelineItem[] {
  const out: TimelineItem[] = [];
  const pd = phoneDigits(c.whatsapp);
  const leads = (db().prepare(
    `SELECT d.contact, d.message, d.ts, d.status, d.listing_id, l.title, l.tipo, l.barrio, b.name biz FROM leads d
     LEFT JOIN listings l ON l.id = d.listing_id JOIN businesses b ON b.id = d.business_id ORDER BY d.ts DESC LIMIT 500`,
  ).all() as { contact: string; message: string | null; ts: number; status: string; listing_id: number | null; title: string | null; tipo: string | null; barrio: string | null; biz: string }[])
    .filter((d) => (c.email && d.contact.trim().toLowerCase() === c.email) || (pd && phoneDigits(d.contact) === pd));
  for (const d of leads)
    out.push({ ts: d.ts, kind: 'Consulta', text: `A ${d.biz} por ${d.title || `${d.tipo ?? 'propiedad'}${d.barrio ? ' en ' + d.barrio : ''}`}${d.message ? `: “${d.message.slice(0, 140)}”` : ''}`, href: d.listing_id ? `/propiedad/${PUBLIC_OFFSET + d.listing_id}` : undefined });
  const alerts = (db().prepare('SELECT summary, whatsapp, email, status, hits, created_at FROM alerts ORDER BY created_at DESC LIMIT 500').all() as { summary: string; whatsapp: string | null; email: string | null; status: string; hits: number; created_at: number }[])
    .filter((a) => (c.email && a.email === c.email) || (pd && phoneDigits(a.whatsapp) === pd));
  for (const a of alerts) out.push({ ts: a.created_at, kind: 'Alerta', text: `${a.summary} · ${a.hits} coincidencias${a.status === 'baja' ? ' · se dio de baja' : ''}` });
  if (c.business_id) {
    const b = db().prepare('SELECT name, plan, created_at FROM businesses WHERE id = ?').get(c.business_id) as { name: string; plan: string; created_at: number } | undefined;
    if (b) out.push({ ts: b.created_at, kind: 'Alta', text: `Se sumó como negocio (${b.name}), plan ${b.plan}` });
    for (const ch of db().prepare("SELECT concept, amount, status, created_at, paid_at FROM charges WHERE business_id = ? AND status != 'anulado' ORDER BY created_at DESC LIMIT 50").all(c.business_id) as { concept: string; amount: number; status: string; created_at: number; paid_at: number | null }[])
      out.push({ ts: ch.paid_at ?? ch.created_at, kind: ch.status === 'pagado' ? 'Pago' : 'Cobro', text: `${ch.concept} · $ ${Math.round(ch.amount).toLocaleString('es-AR')}${ch.status === 'pagado' ? '' : ' · ' + ch.status}` });
    const l = db().prepare("SELECT COUNT(*) n, MAX(updated_at) t FROM listings WHERE business_id = ?").get(c.business_id) as { n: number; t: number | null };
    if (l.n && l.t) out.push({ ts: l.t, kind: 'Avisos', text: `${l.n} propiedades cargadas (última actividad)` });
    const v = db().prepare("SELECT COUNT(*) n FROM events WHERE business_id = ? AND type = 'ficha_view' AND ts > ?").get(c.business_id, now() - 30 * 864e5) as { n: number };
    out.push({ ts: now(), kind: 'Visitas', text: `${v.n} visitas a sus fichas en los últimos 30 días` });
  }
  for (const n of db().prepare('SELECT text, author, ts FROM contact_notes WHERE contact_id = ? ORDER BY ts DESC').all(c.id) as { text: string; author: string | null; ts: number }[])
    out.push({ ts: n.ts, kind: 'Nota', text: n.text + (n.author ? ` · ${n.author}` : '') });
  return out.sort((a, b) => b.ts - a.ts);
}

// ——— Personas de cada ficha (dueño, administradores, encargados…) ———

export const ROLES: [string, string][] = [
  ['dueno', 'Dueño/a'], ['socio', 'Socio/a'], ['administrador', 'Administrador/a'], ['encargado', 'Encargado/a'],
  ['ventas', 'Ventas'], ['administracion', 'Administración y pagos'], ['marketing', 'Marketing'], ['otro', 'Otro'],
];
export const roleName = (r: string) => ROLES.find(([k]) => k === r)?.[1] ?? r;

export type Person = {
  id: number; contact_id: number; role: string; name: string; whatsapp: string | null; email: string | null;
  /** "AAAA-MM-DD" o "--MM-DD" si no se sabe el año */
  birth: string | null; greet: number; notes: string | null; created_at: number;
};

export const peopleOf = (contactId: number) =>
  db().prepare("SELECT * FROM contact_people WHERE contact_id = ? ORDER BY CASE role WHEN 'dueno' THEN 0 WHEN 'socio' THEN 1 WHEN 'administrador' THEN 2 ELSE 3 END, name").all(contactId) as unknown as Person[];

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** "14 de marzo" (+ edad si se sabe el año). */
export function birthLabel(b: string | null, today = new Date()) {
  const m = b?.match(/^(\d{4}|-)-?(\d{2})-(\d{2})$/);
  if (!m) return '';
  const [, y, mm, dd] = m;
  let out = `${Number(dd)} de ${MESES[Number(mm) - 1]}`;
  if (y !== '-') {
    let age = today.getFullYear() - Number(y);
    if (today.getMonth() + 1 < Number(mm) || (today.getMonth() + 1 === Number(mm) && today.getDate() < Number(dd))) age--;
    if (age > 0 && age < 120) out += ` (${age} años)`;
  }
  return out;
}
/** Días que faltan para el próximo cumpleaños (0 = hoy). */
export function daysToBirthday(b: string | null, today = new Date()) {
  const m = b?.match(/(\d{2})-(\d{2})$/);
  if (!m) return null;
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let next = new Date(today.getFullYear(), Number(m[1]) - 1, Number(m[2]));
  if (next < t0) next = new Date(today.getFullYear() + 1, Number(m[1]) - 1, Number(m[2]));
  return Math.round((next.getTime() - t0.getTime()) / 864e5);
}
/** Cumpleaños de los próximos días, de todas las fichas. */
export function upcomingBirthdays(days = 30) {
  const all = db().prepare(
    'SELECT p.*, c.name AS c_name, c.kind AS c_kind FROM contact_people p JOIN contacts c ON c.id = p.contact_id WHERE p.birth IS NOT NULL',
  ).all() as unknown as (Person & { c_name: string | null; c_kind: string })[];
  return all.map((p) => ({ ...p, days: daysToBirthday(p.birth)! })).filter((p) => p.days !== null && p.days <= days).sort((a, b) => a.days - b.days);
}
