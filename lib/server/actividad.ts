import 'server-only';
import { db, now } from './db';
import { PUBLIC_OFFSET } from './listings';
import { money } from './billing';
import { kindLabel } from '@/lib/plans';
import { zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

// "Lo que va pasando": junta en una sola lista, de lo más nuevo a lo más viejo, lo que ya se guarda en cada tabla.

export type Tipo = 'registro' | 'avisame' | 'consulta' | 'tasacion' | 'franquicia' | 'pago' | 'opinion' | 'toque';
export const TIPOS: { id: Tipo; label: string; icon: string }[] = [
  { id: 'registro', label: 'Registros', icon: '🙋' },
  { id: 'avisame', label: 'Avisame', icon: '🔔' },
  { id: 'consulta', label: 'Consultas', icon: '💬' },
  { id: 'tasacion', label: 'Tasaciones', icon: '🏷️' },
  { id: 'franquicia', label: 'Franquicias', icon: '🌎' },
  { id: 'pago', label: 'Pagos', icon: '💵' },
  { id: 'opinion', label: 'Opiniones', icon: '⭐' },
  { id: 'toque', label: 'Toques en WhatsApp', icon: '👆' },
];

export type Item = { tipo: Tipo; ts: number; title: string; text?: string; contact?: string; href?: string };

type Row = Record<string, string | number | null>;
const q = (sql: string, ...a: (string | number)[]) => db().prepare(sql).all(...a) as Row[];
const s = (v: unknown) => (v == null ? '' : String(v));
const join = (...p: unknown[]) => p.map(s).filter(Boolean).join(' · ');
const zona = (z: unknown) => { try { return zoneName(z as ZoneId); } catch { return s(z); } };
const NAME = `COALESCE(NULLIF(l.title, ''), l.tipo || COALESCE(' en ' || l.barrio, ''))`;
const ficha = (id: unknown) => (id ? `/propiedad/${Number(id)}` : undefined);

const SOURCES: Record<Tipo, (before: number, n: number) => Item[]> = {
  registro: (b, n) => [
    ...q('SELECT id, name, kind, email, whatsapp, created_at ts FROM businesses WHERE created_at < ? ORDER BY created_at DESC LIMIT ?', b, n).map((r): Item => ({
      tipo: 'registro', ts: Number(r.ts), title: `Se registró ${s(r.name)}`, text: kindLabel(s(r.kind)), contact: join(r.whatsapp, r.email), href: '/admin/negocios',
    })),
    // Cuentas que entraron con Google y todavía no completaron el alta de un negocio.
    ...q(
      `SELECT u.id, u.name, u.email, u.created_at ts FROM users u WHERE u.created_at < ? AND u.role != 'admin' AND u.google_sub IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM businesses b WHERE b.owner_id = u.id) AND NOT EXISTS (SELECT 1 FROM business_admins a WHERE a.user_id = u.id)
       ORDER BY u.created_at DESC LIMIT ?`, b, n,
    ).map((r): Item => ({ tipo: 'registro', ts: Number(r.ts), title: `${s(r.name) || 'Alguien'} creó una cuenta con Google`, text: 'Todavía no completó el alta de un negocio', contact: s(r.email), href: '/admin/crm' })),
  ],
  avisame: (b, n) => [
    ...q('SELECT name, whatsapp, email, summary, city, created_at ts FROM alerts WHERE created_at < ? ORDER BY created_at DESC LIMIT ?', b, n).map((r): Item => ({
      tipo: 'avisame', ts: Number(r.ts), title: `${s(r.name) || 'Alguien'} quiere que le avisen`, text: join(r.summary, r.city), contact: join(r.whatsapp, r.email), href: '/admin/alertas?tab=todas',
    })),
    ...q(
      `SELECT w.name, w.whatsapp, w.email, w.listing_id, w.created_at ts, ${NAME} prop FROM watches w LEFT JOIN listings l ON l.id = w.listing_id - ${PUBLIC_OFFSET}
       WHERE w.created_at < ? ORDER BY w.created_at DESC LIMIT ?`, b, n,
    ).map((r): Item => ({ tipo: 'avisame', ts: Number(r.ts), title: `${s(r.name) || 'Alguien'} sigue una propiedad por si baja`, text: s(r.prop) || `Propiedad ${s(r.listing_id)}`, contact: join(r.whatsapp, r.email), href: ficha(r.listing_id) })),
  ],
  consulta: (b, n) => q(
    `SELECT c.name, c.contact, c.message, c.listing_id, c.ts, b.name biz, ${NAME} prop FROM leads c JOIN businesses b ON b.id = c.business_id LEFT JOIN listings l ON l.id = c.listing_id
     WHERE c.ts < ? ORDER BY c.ts DESC LIMIT ?`, b, n,
  ).map((r) => ({ tipo: 'consulta', ts: Number(r.ts), title: `${s(r.name)} le consultó a ${s(r.biz)}`, text: join(r.prop, r.message), contact: s(r.contact), href: r.listing_id ? ficha(Number(r.listing_id) + PUBLIC_OFFSET) : undefined })),
  tasacion: (b, n) => q('SELECT op, tipo, zona, barrio, m2, name, contact, ts FROM tasaciones WHERE ts < ? ORDER BY ts DESC LIMIT ?', b, n).map((r) => ({
    tipo: 'tasacion', ts: Number(r.ts), title: `${s(r.name)} pidió una tasación`, text: join(r.op === 'alquiler' ? 'Para alquilar' : 'Para vender', r.tipo, r.barrio, zona(r.zona), r.m2 ? `${s(r.m2)} m²` : ''), contact: s(r.contact), href: '/panel/tasaciones',
  })),
  franquicia: (b, n) => q(
    `SELECT n.text, n.ts, c.id, c.name, c.whatsapp, c.email FROM contact_notes n JOIN contacts c ON c.id = n.contact_id
     WHERE n.author = 'Formulario de franquicias' AND n.ts < ? ORDER BY n.ts DESC LIMIT ?`, b, n,
  ).map((r) => ({ tipo: 'franquicia', ts: Number(r.ts), title: `${s(r.name) || 'Alguien'} quiere la franquicia`, text: s(r.text), contact: join(r.whatsapp, r.email), href: `/admin/crm/${s(r.id)}` })),
  pago: (b, n) => [
    ...q(
      `SELECT c.concept, c.amount, c.informed_at ts, b.name biz FROM charges c JOIN businesses b ON b.id = c.business_id
       WHERE c.status = 'informado' AND c.informed_at < ? ORDER BY c.informed_at DESC LIMIT ?`, b, n,
    ).map((r): Item => ({ tipo: 'pago', ts: Number(r.ts), title: `${s(r.biz)} mandó un comprobante de ${money(Number(r.amount))}`, text: join(r.concept, 'Falta revisarlo'), href: '/admin/cobros' })),
    ...q(
      `SELECT c.concept, c.amount, c.method, c.paid_at ts, b.name biz FROM charges c JOIN businesses b ON b.id = c.business_id
       WHERE c.status = 'pagado' AND c.amount > 0 AND c.method != 'gratis' AND c.paid_at < ? ORDER BY c.paid_at DESC LIMIT ?`, b, n,
    ).map((r): Item => ({ tipo: 'pago', ts: Number(r.ts), title: `Pago de ${s(r.biz)}: ${money(Number(r.amount))}`, text: join(r.concept, /^(mercadopago|mp_)/.test(s(r.method)) ? 'Mercado Pago' : ''), href: '/admin/cobros?tab=todos' })),
  ],
  opinion: (b, n) => [
    ...q('SELECT stars, name, contact, text, ts FROM site_reviews WHERE ts < ? ORDER BY ts DESC LIMIT ?', b, n).map((r): Item => ({
      tipo: 'opinion', ts: Number(r.ts), title: `${s(r.name)} opinó de inmoya: ${s(r.stars)}★`, text: s(r.text), contact: s(r.contact), href: '/admin/opiniones',
    })),
    ...q(`SELECT r.stars, r.name, r.contact, r.text, r.ts, ${NAME} prop FROM reviews r LEFT JOIN listings l ON l.id = r.listing_id WHERE r.ts < ? ORDER BY r.ts DESC LIMIT ?`, b, n).map((r): Item => ({
      tipo: 'opinion', ts: Number(r.ts), title: `${s(r.name)} opinó de una propiedad: ${s(r.stars)}★`, text: join(r.prop, r.text), contact: s(r.contact), href: '/admin/resenas',
    })),
  ],
  // Anónimos: solo se sabe qué tocaron, cuándo y desde qué ciudad.
  toque: (b, n) => q(
    `SELECT e.name, e.prop_id, e.city, e.device, e.path, e.ts, ${NAME} prop, b.name biz FROM events e
       LEFT JOIN listings l ON l.id = e.prop_id - ${PUBLIC_OFFSET} LEFT JOIN businesses b ON b.id = e.business_id
     WHERE e.type = 'click' AND e.name IN ('whatsapp','llamar') AND e.ts < ? AND e.ts >= ? ORDER BY e.ts DESC LIMIT ?`, b, now() - 90 * 864e5, n,
  ).map((r) => ({
    tipo: 'toque', ts: Number(r.ts), title: `Tocaron ${r.name === 'llamar' ? 'Llamar' : 'WhatsApp'}${r.biz ? ` de ${s(r.biz)}` : ''}`,
    text: join(r.prop || (r.prop_id ? `Propiedad ${s(r.prop_id)}` : s(r.path).split('?')[0]), r.city, r.device), href: r.prop_id ? ficha(r.prop_id) : s(r.path).startsWith('/') ? s(r.path).split('?')[0] : undefined,
  })),
};

export const isTipo = (v: unknown): v is Tipo => TIPOS.some((t) => t.id === v);

/** Una tanda de la lista. `next` es desde dónde sigue la tanda siguiente. */
export function actividad(o: { tipo?: Tipo; before?: number; limit?: number }) {
  const n = o.limit ?? 50;
  const before = o.before ?? now() + 60e3;
  const all = (o.tipo ? [o.tipo] : TIPOS.map((t) => t.id)).flatMap((t) => SOURCES[t](before, n + 1)).sort((a, b) => b.ts - a.ts);
  const items = all.slice(0, n);
  return { items, next: all.length > n ? items[n - 1].ts : null };
}

/** App instalada y notificaciones: cuántos dispositivos. */
export function appStats() {
  const week = now() - 7 * 864e5;
  // En iPhone no hay aviso de instalación: cuenta la primera vez que se abre la app en cada dispositivo.
  const inst = db().prepare(
    `SELECT COUNT(*) total, COUNT(CASE WHEN type = 'app_primera' THEN 1 END) ios, COUNT(CASE WHEN ts > ? THEN 1 END) week
     FROM events WHERE type = 'pwa_instalada' OR (type = 'app_primera' AND name = 'ios')`,
  ).get(week) as { total: number; ios: number; week: number };
  const push = db().prepare('SELECT COUNT(*) total, COUNT(CASE WHEN created_at > ? THEN 1 END) week FROM push_subs WHERE fails < 5').get(week) as { total: number; week: number };
  return { inst, push };
}
