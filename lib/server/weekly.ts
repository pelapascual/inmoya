import 'server-only';
import crypto from 'node:crypto';
import { db, getSetting, now, setSetting } from './db';
import { PUBLIC_OFFSET, publicProps } from './listings';
import { SITE, sendMail } from './mail';
import { fmtC, native, propSlug, propTitle, zoneName } from '@/lib/data';
import type { Prop } from '@/lib/types';

// Resumen semanal: lo nuevo de la semana para quienes buscan (mail + texto para WhatsApp y redes)
// y un resumen de visitas y consultas para cada negocio. Sale los lunes si está prendido en el super admin.

export type WeeklyCfg = { clientes: boolean; negocios: boolean };
export const weeklyCfg = () => getSetting<WeeklyCfg>('semanal', { clientes: false, negocios: false });
export const saveWeeklyCfg = (c: WeeklyCfg) => setSetting('semanal', c);

const WEEK = 7 * 864e5;
const weekKey = () => {
  const d = new Date();
  const jan = new Date(d.getFullYear(), 0, 1);
  return `${d.getFullYear()}-${Math.ceil(((d.getTime() - jan.getTime()) / 864e5 + jan.getDay() + 1) / 7)}`;
};

export function weekData() {
  const all = publicProps();
  const nuevas = all.filter((p) => p.days <= 7).sort((a, b) => a.days - b.days);
  const bajas = all.filter((p) => p.drop > 0).sort((a, b) => b.drop / b.price - a.drop / a.price);
  const vistas = db().prepare(`SELECT prop_id id, COUNT(*) n FROM events WHERE type = 'ficha_view' AND prop_id >= ? AND ts >= ? GROUP BY prop_id ORDER BY n DESC LIMIT 6`).all(PUBLIC_OFFSET, now() - WEEK) as { id: number; n: number }[];
  const byId = new Map(all.map((p) => [p.id, p]));
  const masVistas = vistas.map((v) => byId.get(v.id)).filter((p): p is Prop => !!p);
  const negocios = (db().prepare(`SELECT COUNT(*) n FROM businesses WHERE status = 'activo' AND created_at >= ?`).get(now() - WEEK) as { n: number }).n;
  return { total: all.length, nuevas, bajas, masVistas, negocios };
}

const line = (p: Prop) => `• ${p.title || propTitle(p)} en ${p.barrio}, ${zoneName(p.zona)}: ${fmtC(p.price, native(p))}${p.op === 'alquiler' ? '/mes' : p.op === 'temporario' ? '/noche' : ''}`;

/** Texto listo para pegar en WhatsApp, estados o redes. */
export function weeklyText(d = weekData()) {
  const out = [`🏡 *Lo nuevo de la semana en inmoya*`, ''];
  if (d.nuevas.length) out.push(d.nuevas.length === 1 ? `Se sumó 1 propiedad:` : `Se sumaron ${d.nuevas.length} propiedades:`, ...d.nuevas.slice(0, 5).map(line), '');
  if (d.bajas.length) out.push(`⬇️ Bajaron de precio:`, ...d.bajas.slice(0, 3).map(line), '');
  if (d.masVistas.length) out.push(`👀 Las más vistas:`, ...d.masVistas.slice(0, 3).map(line), '');
  if (!d.nuevas.length && !d.bajas.length) out.push(`Hay ${d.total} propiedades publicadas esperándote.`, '');
  out.push(`Miralas todas: ${SITE()}/semana?utm_source=whatsapp&utm_medium=semanal`);
  return out.join('\n');
}

const sign = (email: string) => crypto.createHash('sha256').update(email.toLowerCase() + '|' + (process.env.CRON_KEY || 'inmoya-semanal')).digest('base64url').slice(0, 16);
export const unsubUrl = (email: string) => `${SITE()}/semana/baja?e=${encodeURIComponent(email)}&t=${sign(email)}`;
export function unsubscribe(email: string, t: string) {
  if (!email || sign(email) !== t) return false;
  const list = getSetting<string[]>('semanal_bajas', []);
  if (!list.includes(email.toLowerCase())) setSetting('semanal_bajas', [...list, email.toLowerCase()].slice(-20000));
  return true;
}

/** A quién le llega el resumen de clientes: los que dejaron mail en alertas, favoritos o el CRM con permiso, menos los que se dieron de baja. */
export function weeklyClientList() {
  // También quedan afuera los que se dieron de baja de los mails del super admin.
  const bajas = new Set([...getSetting<string[]>('semanal_bajas', []), ...(db().prepare('SELECT email FROM mail_optout').all() as { email: string }[]).map((r) => r.email)]);
  const rows = db().prepare(
    `SELECT lower(email) e FROM alerts WHERE status = 'activa' AND email LIKE '%@%'
     UNION SELECT lower(email) FROM watches WHERE active = 1 AND email LIKE '%@%'
     UNION SELECT lower(email) FROM contacts WHERE consent = 1 AND kind = 'cliente' AND email LIKE '%@%'`,
  ).all() as { e: string }[];
  return rows.map((r) => r.e).filter((e) => !bajas.has(e));
}

export async function sendWeeklyClients() {
  const d = weekData();
  if (!d.nuevas.length && !d.bajas.length) return 0;
  const wk = weekKey();
  let n = 0;
  for (const e of weeklyClientList()) {
    const ok = await sendMail(e, `Lo nuevo de la semana en inmoya (${d.nuevas.length} nuevas)`, {
      title: 'Lo nuevo de la semana',
      intro: weeklyText(d).replace(/\*/g, '').split('\n').slice(2, -1).join('\n') + `\n\nSi no querés recibir más este resumen: ${unsubUrl(e)}`,
      button: { label: 'Ver todo lo nuevo', url: `${SITE()}/semana?utm_source=email&utm_medium=semanal` },
      audience: 'cliente',
    }, 'semanal', `${e}|${wk}`).catch(() => false);
    if (ok) n++;
  }
  return n;
}

/** Para cada negocio: visitas, consultas y su aviso más visto en la semana. */
export function bizWeek(bizId: number) {
  const since = now() - WEEK;
  const v = db().prepare(`SELECT COUNT(*) n FROM events WHERE business_id = ? AND type = 'ficha_view' AND ts >= ?`).get(bizId, since) as { n: number };
  const l = db().prepare(`SELECT COUNT(*) n FROM leads WHERE business_id = ? AND ts >= ?`).get(bizId, since) as { n: number };
  const top = db().prepare(`SELECT e.prop_id id, COUNT(*) n FROM events e WHERE e.business_id = ? AND e.type = 'ficha_view' AND e.ts >= ? GROUP BY e.prop_id ORDER BY n DESC LIMIT 1`).get(bizId, since) as { id: number; n: number } | undefined;
  const act = db().prepare(`SELECT COUNT(*) n FROM listings WHERE business_id = ? AND status IN ('activa','reservada')`).get(bizId) as { n: number };
  const topP = top ? publicProps().find((p) => p.id === top.id) : undefined;
  return { visitas: v.n, consultas: l.n, activas: act.n, top: topP ? { p: topP, n: top!.n } : null };
}

export function bizWeekText(name: string, w: ReturnType<typeof bizWeek>) {
  return [
    `Hola ${name}! Tu semana en inmoya:`,
    `👀 ${w.visitas} visitas a tus avisos`,
    `💬 ${w.consultas} consultas`,
    `🏠 ${w.activas} avisos activos`,
    ...(w.top ? [`⭐ El más visto: ${w.top.p.title || propTitle(w.top.p)} (${w.top.n} visitas) ${SITE()}/propiedad/${propSlug(w.top.p)}`] : []),
    `Mirá todo en tu panel: ${SITE()}/panel/estadisticas`,
  ].join('\n');
}

export async function sendWeeklyBiz() {
  const wk = weekKey();
  const bizs = db().prepare(`SELECT id, name, email FROM businesses WHERE status = 'activo' AND email LIKE '%@%'`).all() as { id: number; name: string; email: string }[];
  let n = 0;
  for (const b of bizs) {
    const w = bizWeek(b.id);
    if (!w.activas) continue;
    const ok = await sendMail(b.email, `Tu semana en inmoya: ${w.visitas} visitas y ${w.consultas} consultas`, {
      title: 'Tu semana en inmoya',
      intro: bizWeekText(b.name, w).split('\n').slice(1).join('\n'),
      button: { label: 'Ver estadísticas', url: `${SITE()}/panel/estadisticas` },
      audience: 'negocio',
    }, 'semanal_biz', `${b.id}|${wk}`).catch(() => false);
    if (ok) n++;
  }
  return n;
}

/** Desde el cron diario: los lunes manda lo que esté prendido. */
export async function weeklyCron() {
  if (new Date().getDay() !== 1) return 'no es lunes';
  const c = weeklyCfg();
  const out: string[] = [];
  if (c.clientes) out.push(`clientes ${await sendWeeklyClients()}`);
  if (c.negocios) out.push(`negocios ${await sendWeeklyBiz()}`);
  return out.join(', ') || 'apagado';
}
