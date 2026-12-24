import 'server-only';
import webpush from 'web-push';
import { db, getSetting, now, setSetting } from './db';
import { PUBLIC_OFFSET } from './listings';

// Notificaciones push (Web Push, gratis): funcionan en Android, compu y iPhone con la app instalada.
// Las claves VAPID se generan solas la primera vez y quedan en la base (no en el código).

export type PushSub = { id: number; endpoint: string; p256dh: string; auth: string; kind: string; user_id: number | null; business_id: number | null; tokens: string; zonas: string; device: string | null; created_at: number; last_ok: number | null; fails: number };
export type Audience = { kind?: 'todos' | 'cliente' | 'negocio'; zonas?: string[]; device?: 'todos' | 'celu' | 'compu' };
export type Payload = { title: string; body?: string; url?: string; image?: string; tag?: string; id?: string };

export function vapid() {
  let k = getSetting<{ publicKey: string; privateKey: string } | null>('vapid', null);
  if (!k) {
    k = webpush.generateVAPIDKeys();
    setSetting('vapid', k);
  }
  return k;
}
export const vapidPublic = () => vapid().publicKey;

function setup() {
  const k = vapid();
  webpush.setVapidDetails(process.env.SITE_URL || 'https://inmoya.com.ar', k.publicKey, k.privateKey);
}

export function saveSub(s: { endpoint: string; p256dh: string; auth: string; kind: string; userId?: number | null; businessId?: number | null; tokens?: string[]; zonas?: string[]; device?: string }) {
  db().prepare(
    `INSERT INTO push_subs (endpoint, p256dh, auth, kind, user_id, business_id, tokens, zonas, device, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth,
       kind = CASE WHEN excluded.kind = 'negocio' THEN 'negocio' ELSE push_subs.kind END,
       user_id = COALESCE(excluded.user_id, push_subs.user_id), business_id = COALESCE(excluded.business_id, push_subs.business_id),
       tokens = excluded.tokens, zonas = CASE WHEN excluded.zonas = '[]' THEN push_subs.zonas ELSE excluded.zonas END, device = excluded.device, fails = 0`,
  ).run(s.endpoint, s.p256dh, s.auth, s.kind, s.userId ?? null, s.businessId ?? null, JSON.stringify((s.tokens ?? []).slice(0, 40)), JSON.stringify((s.zonas ?? []).slice(0, 10)), s.device ?? null, now());
}
export const removeSub = (endpoint: string) => db().prepare('DELETE FROM push_subs WHERE endpoint = ?').run(endpoint).changes > 0;

/** Manda a una suscripción. Borra las que el navegador dio de baja (404/410). */
async function sendTo(s: PushSub, p: Payload) {
  try {
    await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(p), { TTL: 3 * 86400, urgency: 'normal' });
    db().prepare('UPDATE push_subs SET last_ok = ?, fails = 0 WHERE id = ?').run(now(), s.id);
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) db().prepare('DELETE FROM push_subs WHERE id = ?').run(s.id);
    else db().prepare('UPDATE push_subs SET fails = fails + 1 WHERE id = ?').run(s.id);
    return false;
  }
}

export function audienceSubs(a: Audience) {
  let list = db().prepare('SELECT * FROM push_subs WHERE fails < 5').all() as unknown as PushSub[];
  if (a.kind === 'cliente' || a.kind === 'negocio') list = list.filter((s) => s.kind === a.kind);
  if (a.zonas?.length) list = list.filter((s) => { const z: string[] = JSON.parse(s.zonas); return !z.length || z.some((x) => a.zonas!.includes(x)); });
  if (a.device === 'celu' || a.device === 'compu') list = list.filter((s) => s.device === a.device);
  return list;
}

/** Campaña desde el super admin: manda en tandas de 20 y guarda el resultado. */
export async function sendCampaign(c: { title: string; body?: string; url?: string; image?: string; audience: Audience; author?: string }) {
  setup();
  const subs = audienceSubs(c.audience);
  const id = Number(db().prepare('INSERT INTO push_campaigns (title, body, url, image, audience, targets, author, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(c.title, c.body ?? null, c.url ?? null, c.image ?? null, JSON.stringify(c.audience), subs.length, c.author ?? null, now()).lastInsertRowid);
  const sep = c.url?.includes('?') ? '&' : '?';
  const p: Payload = { title: c.title, body: c.body, image: c.image || undefined, id: 'c' + id, tag: 'c' + id, url: (c.url || '/') + `${sep}utm_source=push&utm_medium=campania&utm_campaign=${id}` };
  let ok = 0, bad = 0;
  for (let i = 0; i < subs.length; i += 20) {
    const r = await Promise.all(subs.slice(i, i + 20).map((s) => sendTo(s, p)));
    ok += r.filter(Boolean).length; bad += r.filter((x) => !x).length;
  }
  db().prepare('UPDATE push_campaigns SET sent = ?, failed = ? WHERE id = ?').run(ok, bad, id);
  return { id, targets: subs.length, ok, bad };
}

/** Prueba: manda solo a los dispositivos del admin que está mirando. */
export async function sendTest(userId: number, p: Payload) {
  setup();
  const subs = db().prepare('SELECT * FROM push_subs WHERE user_id = ?').all(userId) as unknown as PushSub[];
  let ok = 0;
  for (const s of subs) if (await sendTo(s, { ...p, tag: 'prueba' })) ok++;
  return { targets: subs.length, ok };
}

/** A todos los dispositivos de un negocio (consultas nuevas, pagos aprobados…). */
export async function pushBusiness(businessId: number, p: Payload) {
  const subs = db().prepare('SELECT * FROM push_subs WHERE business_id = ? AND fails < 5').all(businessId) as unknown as PushSub[];
  if (!subs.length) return 0;
  setup();
  let ok = 0;
  for (const s of subs) if (await sendTo(s, p)) ok++;
  return ok;
}

// Dispositivos donde un super admin activó las notificaciones.
const ADMIN_SUBS = "SELECT s.* FROM push_subs s JOIN users u ON u.id = s.user_id WHERE u.role = 'admin' AND s.fails < 5";
export const adminDevices = () => db().prepare(ADMIN_SUBS).all().length;

/** Aviso al equipo de inmoya. Con la misma ref no se manda dos veces. */
export async function pushAdmins(ref: string, p: Payload) {
  const subs = db().prepare(ADMIN_SUBS).all() as unknown as PushSub[];
  if (!subs.length || !once(ref)) return 0;
  setup();
  return (await Promise.all(subs.map((s) => sendTo(s, p)))).filter(Boolean).length;
}

export function trackEvent(id: string, t: string) {
  const m = /^c(\d+)$/.exec(id);
  if (!m) return;
  const col = t === 'abierta' ? 'opened' : t === 'recibida' ? 'received' : null;
  if (col) db().prepare(`UPDATE push_campaigns SET ${col} = ${col} + 1 WHERE id = ?`).run(Number(m[1]));
}

const once = (ref: string) => db().prepare('INSERT OR IGNORE INTO push_sent (ref, ts) VALUES (?, ?)').run(ref, now()).changes > 0;

/** Avisos personales (alertas y favoritos) a quien activó las notificaciones en su celu o compu. */
export async function personalPushes() {
  const subs = db().prepare("SELECT * FROM push_subs WHERE tokens != '[]' AND fails < 5").all() as unknown as PushSub[];
  if (!subs.length) return 0;
  setup();
  const byToken = new Map<string, PushSub[]>();
  for (const s of subs) for (const t of JSON.parse(s.tokens) as string[]) byToken.set(t, [...(byToken.get(t) ?? []), s]);
  let n = 0;
  const hits = db().prepare(
    `SELECT h.alert_id, h.listing_id, a.token, a.summary, a.email, l.title, l.tipo, l.barrio FROM alert_hits h JOIN alerts a ON a.id = h.alert_id JOIN listings l ON l.id = h.listing_id
     WHERE h.sent_at IS NULL AND a.status = 'activa' AND l.status IN ('activa','reservada') LIMIT 500`,
  ).all() as { alert_id: number; listing_id: number; token: string; summary: string; email: string | null; title: string | null; tipo: string; barrio: string | null }[];
  for (const h of hits) {
    const to = byToken.get(h.token);
    if (!to || !once(`a${h.alert_id}-${h.listing_id}`)) continue;
    const name = h.title || `${h.tipo}${h.barrio ? ' en ' + h.barrio : ''}`;
    for (const s of to) if (await sendTo(s, { title: 'Entró algo para tu búsqueda', body: `${name} · ${h.summary}`, url: `/propiedad/${h.listing_id + PUBLIC_OFFSET}?utm_source=push&utm_medium=alerta`, tag: 'a' + h.alert_id })) n++;
    // Si no dejó mail, el push es el aviso: lo damos por enviado.
    if (!h.email) db().prepare('UPDATE alert_hits SET sent_at = ? WHERE alert_id = ? AND listing_id = ?').run(now(), h.alert_id, h.listing_id);
  }
  const evs = db().prepare(
    `SELECT e.id, e.kind, w.token, w.listing_id, w.email, l.title, COALESCE(l.tipo, a.tipo) tipo, COALESCE(l.barrio, a.barrio) barrio FROM watch_events e JOIN watches w ON w.id = e.watch_id
     LEFT JOIN listings l ON l.id = w.listing_id - ${PUBLIC_OFFSET} LEFT JOIN listing_archive a ON a.id = w.listing_id - ${PUBLIC_OFFSET}
     WHERE e.sent_at IS NULL AND w.active = 1 AND (l.id IS NOT NULL OR a.id IS NOT NULL) LIMIT 500`,
  ).all() as { id: number; kind: string; token: string; listing_id: number; email: string | null; title: string | null; tipo: string; barrio: string | null }[];
  for (const e of evs) {
    const to = byToken.get(e.token);
    if (!to || !once('w' + e.id)) continue;
    const name = e.title || `${e.tipo}${e.barrio ? ' en ' + e.barrio : ''}`;
    const title = e.kind === 'baja' ? '¡Bajó de precio una favorita!' : e.kind === 'retirada' ? 'Dieron de baja una favorita' : 'Novedades de una favorita';
    for (const s of to) if (await sendTo(s, { title, body: name, url: `/propiedad/${e.listing_id}?utm_source=push&utm_medium=favorito`, tag: 'w' + e.id })) n++;
    if (!e.email) db().prepare('UPDATE watch_events SET sent_at = ? WHERE id = ?').run(now(), e.id);
  }
  return n;
}

export function pushStats() {
  return db().prepare(
    `SELECT COUNT(*) total, COUNT(CASE WHEN kind = 'cliente' THEN 1 END) cli, COUNT(CASE WHEN kind = 'negocio' THEN 1 END) neg,
            COUNT(CASE WHEN device = 'celu' THEN 1 END) celu, COUNT(CASE WHEN created_at > ? THEN 1 END) week FROM push_subs`,
  ).get(now() - 7 * 864e5) as { total: number; cli: number; neg: number; celu: number; week: number };
}
