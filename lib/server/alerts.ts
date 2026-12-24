import 'server-only';
import crypto from 'node:crypto';
import { db, getSetting, now, setSetting, tx } from './db';
import { PUBLIC_OFFSET, toProp } from './listings';
import { filtersFromParams, passes } from '@/lib/search';
import { zoneName } from '@/lib/data';
import type { Op, ZoneId } from '@/lib/types';
import { OP_TXT } from '@/lib/temporario';
import { isTipo, tipoDef } from '@/lib/tipos';

// Alertas de búsqueda: quien no encuentra lo que busca deja su contacto y le avisamos cuando entra algo que coincide.
// También es el mejor dato de demanda: qué se busca, dónde y a qué precio, y no hay.

export type Alert = {
  id: number; token: string; name: string | null; whatsapp: string | null; email: string | null; push: string | null;
  query: string; summary: string; op: string | null; tipo: string | null; zonas: string | null; pmax: number | null; cur: string | null; dorm: number | null;
  source: string | null; status: string; results: number; hits: number; notified: number; last_hit_at: number | null; created_at: number;
};

export function createAlert(a: { query: string; summary: string; name: string; whatsapp: string; email: string; source: string; results: number; sid: string; country: string | null; city: string | null }) {
  const f = filtersFromParams(new URLSearchParams(a.query));
  const token = crypto.randomBytes(16).toString('base64url');
  // Si ya dejó la misma búsqueda con el mismo contacto, no la duplicamos.
  const dup = db().prepare("SELECT token FROM alerts WHERE query = ? AND status = 'activa' AND (whatsapp = ? OR email = ?)").get(a.query, a.whatsapp || '-', a.email || '-') as { token: string } | undefined;
  if (dup) return dup.token;
  db().prepare(
    `INSERT INTO alerts (token, name, whatsapp, email, query, summary, op, tipo, zonas, pmax, cur, dorm, source, sid, country, city, results, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(token, a.name || null, a.whatsapp || null, a.email || null, a.query, a.summary, f.op, f.tipo, JSON.stringify(f.zonas), f.pmax, f.cur, f.dorm, a.source, a.sid, a.country, a.city, a.results, now());
  return token;
}

export const alertId = (token: string) => (db().prepare('SELECT id FROM alerts WHERE token = ?').get(token) as { id: number } | undefined)?.id ?? 0;

const SELECT = `SELECT l.*, b.name b_name, b.slug b_slug, b.whatsapp b_whatsapp, b.instagram b_instagram, b.verified b_verified
  FROM listings l JOIN businesses b ON b.id = l.business_id`;

/** Cruza las propiedades publicadas desde la última vez con todas las alertas activas. Es rápido y se puede llamar seguido. */
export function matchNew() {
  const since = getSetting<number>('alerts_checked_at', 0);
  const t = now();
  const rows = db().prepare(`${SELECT} WHERE l.status IN ('activa','reservada') AND b.status = 'activo' AND COALESCE(l.published_at, l.updated_at) > ?`).all(since) as never[];
  setSetting('alerts_checked_at', t);
  if (!rows.length) return 0;
  const props = rows.map(toProp);
  const alerts = db().prepare("SELECT id, query FROM alerts WHERE status = 'activa'").all() as { id: number; query: string }[];
  let n = 0;
  tx(() => {
    const ins = db().prepare('INSERT OR IGNORE INTO alert_hits (alert_id, listing_id, ts) VALUES (?,?,?)');
    const upd = db().prepare('UPDATE alerts SET hits = hits + 1, last_hit_at = ? WHERE id = ?');
    for (const a of alerts) {
      const f = filtersFromParams(new URLSearchParams(a.query));
      for (const p of props) {
        if (!passes(p, f)) continue;
        if (ins.run(a.id, p.id - PUBLIC_OFFSET, t).changes) {
          upd.run(t, a.id);
          n++;
        }
      }
    }
  });
  return n;
}

/** Coincidencias que todavía no se avisaron, con lo necesario para mandarlas. */
export function pendingHits(limit = 200) {
  return db().prepare(
    `SELECT h.alert_id, h.listing_id, h.ts, a.name, a.whatsapp, a.email, a.summary, a.token, l.title, l.tipo, l.barrio, l.zona, l.price, l.op
     FROM alert_hits h JOIN alerts a ON a.id = h.alert_id JOIN listings l ON l.id = h.listing_id
     WHERE h.sent_at IS NULL AND a.status = 'activa' AND l.status IN ('activa','reservada') ORDER BY h.ts DESC LIMIT ?`,
  ).all(limit) as {
    alert_id: number; listing_id: number; ts: number; name: string | null; whatsapp: string | null; email: string | null; summary: string; token: string;
    title: string | null; tipo: string; barrio: string | null; zona: string; price: number; op: string;
  }[];
}

export function markSent(alertId: number, listingId: number) {
  const r = db().prepare('UPDATE alert_hits SET sent_at = ? WHERE alert_id = ? AND listing_id = ? AND sent_at IS NULL').run(now(), alertId, listingId);
  if (r.changes) db().prepare('UPDATE alerts SET notified = notified + 1 WHERE id = ?').run(alertId);
}

export function unsubscribe(token: string) {
  return db().prepare("UPDATE alerts SET status = 'baja' WHERE token = ?").run(token).changes > 0;
}

/** Demanda agrupada (sin datos personales): qué se busca y cuánta gente lo espera. */
export function demand(opts: { zonas?: string[]; days?: number; onlyUnmet?: boolean } = {}) {
  const since = now() - (opts.days ?? 90) * 864e5;
  const rows = db().prepare("SELECT op, tipo, zonas, pmax, cur, dorm, hits, results FROM alerts WHERE status = 'activa' AND created_at > ?").all(since) as Pick<Alert, 'op' | 'tipo' | 'zonas' | 'pmax' | 'cur' | 'dorm' | 'hits' | 'results'>[];
  const g = new Map<string, { op: string; tipo: string; zona: string; dorm: number; prices: number[]; cur: string; people: number; unmet: number }>();
  for (const r of rows) {
    const zs: string[] = r.zonas ? JSON.parse(r.zonas) : [];
    for (const z of zs.length ? zs : ['todas']) {
      if (opts.zonas?.length && z !== 'todas' && !opts.zonas.includes(z)) continue;
      const k = [r.op, r.tipo, z, r.dorm ?? 0].join('|');
      const e = g.get(k) ?? { op: r.op ?? 'venta', tipo: r.tipo ?? 'all', zona: z, dorm: r.dorm ?? 0, prices: [], cur: r.cur ?? 'USD', people: 0, unmet: 0 };
      e.people++;
      if (!r.hits) e.unmet++;
      if (r.pmax) e.prices.push(r.pmax);
      g.set(k, e);
    }
  }
  return [...g.values()]
    .filter((e) => !opts.onlyUnmet || e.unmet)
    .map((e) => ({ ...e, zonaName: e.zona === 'todas' ? 'Cualquier zona' : zoneName(e.zona as ZoneId), pmax: e.prices.length ? e.prices.sort((a, b) => a - b)[Math.floor(e.prices.length / 2)] : null }))
    .sort((a, b) => b.unmet - a.unmet || b.people - a.people)
    .slice(0, 40);
}

export const demandLabel = (d: { op: string; tipo: string; dorm: number; zonaName: string; pmax: number | null; cur: string }) =>
  `${isTipo(d.tipo) ? tipoDef(d.tipo).short : 'Propiedad'}${d.dorm ? ` ${d.dorm}+ dorm.` : ''} ${OP_TXT[d.op as Op]?.en ?? 'en venta'} · ${d.zonaName}${d.pmax ? ` · hasta ${d.cur === 'USD' ? 'USD' : '$'} ${Math.round(d.pmax).toLocaleString('es-AR')}` : ''}`;
