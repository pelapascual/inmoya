import 'server-only';
import crypto from 'node:crypto';
import { db, getSetting, now, setSetting } from './db';
import { SITE, mailReady, renderMail, sendMail, type MailBody } from './mail';

// Envíos de mail del super admin: escribir un mensaje propio y mandarlo a todos o a un grupo
// (inmobiliarias, comercios, gente con alertas, por zona…). Sale en tandas, despacito, para no pasarse
// del límite por hora del hosting. Cada mail trae su link de baja y queda todo en el historial.

export const GROUPS = [
  { id: 'inmobiliaria', label: 'Inmobiliarias y corredores', hint: 'Negocios activos' },
  { id: 'particular', label: 'Dueños directos', hint: 'Negocios activos' },
  { id: 'comercio', label: 'Comercios', hint: 'Negocios activos' },
  { id: 'servicios', label: 'Prestadores de servicios', hint: 'Negocios activos' },
  { id: 'alertas', label: 'Gente con alertas de búsqueda', hint: 'Alertas activas con mail' },
  { id: 'favoritos', label: 'Gente que sigue favoritos', hint: 'Favoritos activos con mail' },
  { id: 'crm', label: 'Clientes del CRM con permiso', hint: 'Dieron permiso para recibir mails' },
  { id: 'usuarios', label: 'Todas las cuentas registradas', hint: 'Cualquiera que se haya registrado' },
  { id: 'g_propietario', label: 'Propietarios de Gestión', hint: 'Cartera de cada inmobiliaria' },
  { id: 'g_inquilino', label: 'Inquilinos de Gestión', hint: 'Cartera de cada inmobiliaria' },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];
export const groupLabel = (g: string) => GROUPS.find((x) => x.id === g)?.label ?? g;
/** Grupos que no tienen zona: si se filtra por zona, quedan afuera. */
export const NO_ZONE: GroupId[] = ['crm', 'usuarios'];

export type Audience = { groups: GroupId[]; zonas: string[] };
export type Campaign = {
  id: number; subject: string; title: string; body: string; button_label: string | null; button_url: string | null; audience: string;
  status: 'borrador' | 'enviando' | 'pausada' | 'enviada' | 'cancelada'; targets: number; sent: number; failed: number; skipped: number;
  author: string | null; created_at: number; started_at: number | null; finished_at: number | null;
};
export type Recipient = { email: string; name: string | null; grp: GroupId };

const isMail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const inZones = (json: string | null, zonas: string[]) => {
  try {
    const z = JSON.parse(json || '[]');
    return Array.isArray(z) && z.some((x) => zonas.includes(String(x)));
  } catch {
    return false;
  }
};

/** Bajas: las de estos envíos y también las del resumen semanal (quien dijo "no me manden más", no recibe). */
export function optedOut() {
  const s = new Set((db().prepare('SELECT email FROM mail_optout').all() as { email: string }[]).map((r) => r.email));
  for (const e of getSetting<string[]>('semanal_bajas', [])) s.add(e.toLowerCase());
  return s;
}

/** Arma la lista de destinatarios, sin repetidos (cada mail cuenta en el primer grupo que lo trae). */
export function recipients(a: Audience, opts: { keepOptedOut?: boolean } = {}) {
  const zonas = a.zonas;
  const byZone = zonas.length > 0;
  const out = new Map<string, Recipient>();
  const add = (email: string | null, name: string | null, grp: GroupId) => {
    const e = (email || '').trim().toLowerCase();
    if (!isMail(e) || out.has(e)) return;
    out.set(e, { email: e, name: name?.trim() || null, grp });
  };
  const q = <T,>(sql: string, ...p: (string | number)[]) => db().prepare(sql).all(...p) as T[];
  for (const g of a.groups) {
    if (byZone && NO_ZONE.includes(g)) continue;
    if (g === 'inmobiliaria' || g === 'particular' || g === 'comercio' || g === 'servicios') {
      const kinds = g === 'inmobiliaria' ? ['inmobiliaria', 'gestion'] : [g];
      const rows = q<{ email: string | null; name: string; zones: string }>(
        `SELECT COALESCE(NULLIF(b.email, ''), u.email) email, b.name, b.zones FROM businesses b JOIN users u ON u.id = b.owner_id
         WHERE b.status = 'activo' AND b.kind IN (${kinds.map(() => '?').join(',')})`, ...kinds);
      for (const r of rows) if (!byZone || inZones(r.zones, zonas)) add(r.email, r.name, g);
    } else if (g === 'alertas') {
      const rows = q<{ email: string; name: string | null; zonas: string | null }>(`SELECT email, name, zonas FROM alerts WHERE status = 'activa' AND email LIKE '%@%' ORDER BY id DESC`);
      for (const r of rows) if (!byZone || inZones(r.zonas, zonas)) add(r.email, r.name, g);
    } else if (g === 'favoritos') {
      const rows = q<{ email: string; name: string | null; zona: string | null }>(
        `SELECT w.email, w.name, l.zona FROM watches w LEFT JOIN listings l ON l.id = w.listing_id WHERE w.active = 1 AND w.email LIKE '%@%' ORDER BY w.id DESC`);
      for (const r of rows) if (!byZone || (r.zona && zonas.includes(r.zona))) add(r.email, r.name, g);
    } else if (g === 'crm') {
      for (const r of q<{ email: string; name: string | null }>(`SELECT email, name FROM contacts WHERE consent = 1 AND email LIKE '%@%'`)) add(r.email, r.name, g);
    } else if (g === 'usuarios') {
      for (const r of q<{ email: string; name: string | null }>(`SELECT email, name FROM users WHERE email LIKE '%@%'`)) add(r.email, r.name, g);
    } else if (g === 'g_propietario') {
      const rows = q<{ email: string; name: string; zonas: string | null }>(
        `SELECT p.email, p.name,
           (SELECT json_group_array(u.zona) FROM g_units u WHERE u.zona IS NOT NULL AND (u.owner_id = p.id
              OR EXISTS (SELECT 1 FROM g_links k WHERE k.unit_id = u.id AND k.person_id = p.id AND k.role = 'propietario'))) zonas
         FROM g_people p JOIN businesses b ON b.id = p.business_id
         WHERE b.status = 'activo' AND p.role = 'propietario' AND p.email LIKE '%@%'`);
      for (const r of rows) if (!byZone || inZones(r.zonas, zonas)) add(r.email, r.name, g);
    } else if (g === 'g_inquilino') {
      const rows = q<{ email: string; name: string; zonas: string | null }>(
        `SELECT p.email, p.name,
           (SELECT json_group_array(u.zona) FROM g_contracts c JOIN g_units u ON u.id = c.unit_id
              WHERE c.tenant_id = p.id AND c.status = 'vigente' AND u.zona IS NOT NULL) zonas
         FROM g_people p JOIN businesses b ON b.id = p.business_id
         WHERE b.status = 'activo' AND p.role = 'inquilino' AND p.email LIKE '%@%'`);
      for (const r of rows) if (!byZone || inZones(r.zonas, zonas)) add(r.email, r.name, g);
    }
  }
  const all = [...out.values()];
  if (opts.keepOptedOut) return all;
  const bajas = optedOut();
  return all.filter((r) => !bajas.has(r.email));
}

/** Cuántos por grupo y cuántos quedan afuera por haberse dado de baja. */
export function audienceSummary(a: Audience) {
  const all = recipients(a, { keepOptedOut: true });
  const bajas = optedOut();
  const ok = all.filter((r) => !bajas.has(r.email));
  const per: Record<string, number> = {};
  for (const r of ok) per[r.grp] = (per[r.grp] ?? 0) + 1;
  return { total: ok.length, bajas: all.length - ok.length, per, sample: ok.slice(0, 12) };
}

export const parseAudience = (s: string): Audience => {
  try {
    const a = JSON.parse(s);
    return { groups: (a.groups ?? []).filter((g: string) => GROUPS.some((x) => x.id === g)), zonas: (a.zonas ?? []).map(String) };
  } catch {
    return { groups: [], zonas: [] };
  }
};

// ——— Baja ———
const sign = (email: string) => crypto.createHmac('sha256', process.env.CRON_KEY || 'inmoya-envios').update('baja|' + email.toLowerCase()).digest('base64url').slice(0, 18);
export const unsubUrl = (email: string) => `${SITE()}/mails/baja?e=${encodeURIComponent(email)}&t=${sign(email)}`;
export function unsubscribe(email: string, t: string, source = 'link') {
  const e = email.trim().toLowerCase();
  if (!e || sign(e) !== t) return false;
  db().prepare('INSERT OR IGNORE INTO mail_optout (email, ts, source) VALUES (?,?,?)').run(e, now(), source);
  return true;
}
export const optoutCount = () => (db().prepare('SELECT COUNT(*) n FROM mail_optout').get() as { n: number }).n;
export function resubscribe(email: string) {
  db().prepare('DELETE FROM mail_optout WHERE email = ?').run(email.trim().toLowerCase());
}

// ——— El mail ———
const BIZ_GROUPS = ['inmobiliaria', 'particular', 'comercio', 'servicios'];
/** Cómo se lo nombra: a un negocio por su nombre completo ("Inmo Norte"), a una persona por el nombre de pila. */
export const nameFor = (r: { name: string | null; grp?: string }) => {
  const n = (r.name || '').trim();
  if (!n) return '';
  return r.grp && BIZ_GROUPS.includes(r.grp) && r.grp !== 'particular' ? n : n.split(/\s+/)[0];
};
/** {nombre} se cambia por el nombre; si no hay, se saca prolijo ("Hola {nombre}!" → "Hola!"). */
export function personalize(text: string, name: string) {
  return text.replace(/\s*\{nombre\}/gi, name ? ' ' + name : '').replace(/^\s+/, '');
}

const withUtm = (url: string, id: number) => {
  const abs = /^https?:\/\//.test(url) ? url : SITE() + (url.startsWith('/') ? url : '/' + url);
  if (!abs.startsWith(SITE())) return abs;
  return abs + (abs.includes('?') ? '&' : '?') + `utm_source=email&utm_medium=envio&utm_campaign=${id}`;
};

export function campaignMail(c: Pick<Campaign, 'id' | 'title' | 'body' | 'button_label' | 'button_url'>, r: { email: string; name: string | null; grp?: string }): MailBody {
  const negocio = !!r.grp && BIZ_GROUPS.includes(r.grp);
  const n = nameFor(r);
  return {
    title: personalize(c.title, n),
    intro: personalize(c.body, n),
    button: c.button_label && c.button_url ? { label: c.button_label, url: withUtm(c.button_url, c.id) } : undefined,
    audience: negocio ? 'negocio' : 'cliente',
    unsub: unsubUrl(r.email),
  };
}

export const previewHtml = (c: Campaign, r: { email: string; name: string | null; grp?: string }) => renderMail(campaignMail(c, r)).html;

const headers = (email: string) => ({ 'List-Unsubscribe': `<${unsubUrl(email)}>` });

export const getCampaign = (id: number) => db().prepare('SELECT * FROM mail_campaigns WHERE id = ?').get(id) as Campaign | undefined;
export const listCampaigns = (limit = 40) => db().prepare('SELECT * FROM mail_campaigns ORDER BY id DESC LIMIT ?').all(limit) as Campaign[];

export function saveDraft(id: number | null, d: { subject: string; title: string; body: string; button_label: string; button_url: string; audience: Audience; author: string }) {
  const aud = JSON.stringify(d.audience);
  if (id) {
    const c = getCampaign(id);
    if (c && c.status === 'borrador') {
      db().prepare('UPDATE mail_campaigns SET subject=?, title=?, body=?, button_label=?, button_url=?, audience=? WHERE id=?')
        .run(d.subject, d.title, d.body, d.button_label || null, d.button_url || null, aud, id);
      return id;
    }
  }
  return Number(db().prepare('INSERT INTO mail_campaigns (subject, title, body, button_label, button_url, audience, author, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(d.subject, d.title, d.body, d.button_label || null, d.button_url || null, aud, d.author, now()).lastInsertRowid);
}

/** Prueba: solo a la casilla que diga el admin. No toca la lista ni los números del envío. */
export async function sendCampaignTest(c: Campaign, to: string, name: string | null) {
  const r = { email: to, name: name || 'Juan' };
  return sendMail(to, '[Prueba] ' + personalize(c.subject, nameFor(r)), campaignMail(c, r), 'campana_prueba', undefined, headers(to));
}

/** Congela la lista de destinatarios y arranca a mandar. */
export function startCampaign(id: number) {
  const c = getCampaign(id);
  if (!c || c.status !== 'borrador') return 0;
  const list = recipients(parseAudience(c.audience));
  const ins = db().prepare('INSERT OR IGNORE INTO mail_campaign_to (campaign_id, email, name, grp) VALUES (?,?,?,?)');
  db().exec('BEGIN');
  try {
    for (const r of list) ins.run(id, r.email, r.name, r.grp);
    db().prepare("UPDATE mail_campaigns SET status = 'enviando', targets = ?, started_at = ? WHERE id = ?").run(list.length, now(), id);
    db().exec('COMMIT');
  } catch (e) {
    db().exec('ROLLBACK');
    throw e;
  }
  kick();
  return list.length;
}

export function setStatus(id: number, status: 'pausada' | 'enviando' | 'cancelada') {
  const c = getCampaign(id);
  if (!c) return;
  const ok = (status === 'pausada' && c.status === 'enviando') || (status === 'enviando' && c.status === 'pausada') ||
    (status === 'cancelada' && ['enviando', 'pausada', 'borrador'].includes(c.status));
  if (!ok) return;
  db().prepare('UPDATE mail_campaigns SET status = ?, finished_at = ? WHERE id = ?').run(status, status === 'cancelada' ? now() : null, id);
  if (status === 'enviando') kick();
}

export function deleteDraft(id: number) {
  db().prepare("DELETE FROM mail_campaigns WHERE id = ? AND status = 'borrador'").run(id);
}

export function campaignRecipients(id: number, status?: string, limit = 200) {
  return (status
    ? db().prepare('SELECT * FROM mail_campaign_to WHERE campaign_id = ? AND status = ? ORDER BY ts DESC LIMIT ?').all(id, status, limit)
    : db().prepare('SELECT * FROM mail_campaign_to WHERE campaign_id = ? ORDER BY ts DESC LIMIT ?').all(id, limit)) as
    { email: string; name: string | null; grp: string; status: string; error: string | null; ts: number | null }[];
}

// ——— Ritmo ———
export type PaceCfg = { porHora: number };
export const paceCfg = () => getSetting<PaceCfg>('envios_mail', { porHora: 200 });
export const savePaceCfg = (c: PaceCfg) => setSetting('envios_mail', { porHora: Math.max(10, Math.min(2000, Math.round(c.porHora) || 200)) });

const g = globalThis as unknown as { __iyMailRunner?: boolean };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Arranca el que manda, si no está andando. Lo llaman el envío, el cron diario y la página del admin (por si el servidor se reinició). */
export function kick() {
  if (g.__iyMailRunner || !mailReady()) return;
  // Los que quedaron "mandando" por un corte vuelven a la fila (el registro de mails evita repetirlos).
  db().prepare("UPDATE mail_campaign_to SET status = 'pendiente' WHERE status = 'mandando' AND ts < ?").run(now() - 10 * 60_000);
  g.__iyMailRunner = true;
  void run().catch(() => {}).finally(() => { g.__iyMailRunner = false; });
}
export const running = () => !!g.__iyMailRunner;

async function run() {
  for (;;) {
    const c = db().prepare("SELECT * FROM mail_campaigns WHERE status = 'enviando' ORDER BY started_at, id LIMIT 1").get() as Campaign | undefined;
    if (!c) return;
    if (!mailReady()) return;
    // Se "toma" el destinatario en una sola sentencia: si el hosting corre dos procesos, no le llega dos veces.
    const r = db().prepare(
      `UPDATE mail_campaign_to SET status = 'mandando', ts = ? WHERE campaign_id = ? AND email =
         (SELECT email FROM mail_campaign_to WHERE campaign_id = ? AND status = 'pendiente' LIMIT 1) RETURNING email, name, grp`,
    ).get(now(), c.id, c.id) as Recipient | undefined;
    if (!r) {
      if (db().prepare("SELECT 1 FROM mail_campaign_to WHERE campaign_id = ? AND status = 'mandando'").get(c.id)) return;
      db().prepare("UPDATE mail_campaigns SET status = 'enviada', finished_at = ? WHERE id = ? AND status = 'enviando'").run(now(), c.id);
      continue;
    }
    const mark = (status: string, error?: string) => {
      db().prepare('UPDATE mail_campaign_to SET status = ?, error = ?, ts = ? WHERE campaign_id = ? AND email = ?').run(status, error ?? null, now(), c.id, r.email);
      const col = status === 'enviado' ? 'sent' : status === 'baja' ? 'skipped' : 'failed';
      db().prepare(`UPDATE mail_campaigns SET ${col} = ${col} + 1 WHERE id = ?`).run(c.id);
    };
    if (db().prepare('SELECT 1 FROM mail_optout WHERE email = ?').get(r.email)) { mark('baja'); continue; }
    const ref = `${c.id}|${r.email}`;
    // Si el servidor se cortó justo después de mandarlo, no sale dos veces.
    if (db().prepare("SELECT 1 FROM mail_log WHERE kind = 'campana' AND ref = ? AND status = 'enviado'").get(ref)) { mark('enviado'); continue; }
    const ok = await sendMail(r.email, personalize(c.subject, nameFor(r)), campaignMail(c, r), 'campana', ref, headers(r.email)).catch(() => false);
    if (ok) mark('enviado');
    else {
      const err = db().prepare("SELECT error FROM mail_log WHERE kind = 'campana' AND ref = ? ORDER BY id DESC LIMIT 1").get(ref) as { error: string | null } | undefined;
      mark('error', err?.error ?? 'No se pudo mandar');
    }
    await sleep(Math.round(3600_000 / paceCfg().porHora));
  }
}

/** Desde el cron diario: si quedó algún envío a medias (por un reinicio), lo retoma. */
export function campaignsCron() {
  const n = (db().prepare("SELECT COUNT(*) n FROM mail_campaigns WHERE status = 'enviando'").get() as { n: number }).n;
  if (n) kick();
  return n ? `${n} en curso` : 'nada pendiente';
}
