import 'server-only';
import crypto from 'node:crypto';
import { db, now, tx } from './db';
import { PUBLIC_OFFSET } from './listings';

// "Avisame si baja": cada favorito puede quedar vigilado. Si baja de precio, se reserva o vuelve a estar, queda para avisar.
export type WatchEvent = 'baja' | 'reservada' | 'vendida' | 'vuelve' | 'pausada' | 'retirada';
export const WATCH_LABEL: Record<WatchEvent, string> = {
  baja: 'Bajó de precio', reservada: 'Se reservó', vendida: 'Se vendió o alquiló', vuelve: 'Volvió a estar disponible', pausada: 'La sacaron por ahora', retirada: 'La dieron de baja',
};

type L = { id: number; price: number; status: string };
const current = (publicId: number) =>
  publicId > PUBLIC_OFFSET ? (db().prepare('SELECT id, price, status FROM listings WHERE id = ?').get(publicId - PUBLIC_OFFSET) as L | undefined) : undefined;

export function addWatch(w: { token?: string; listing: number; name: string; whatsapp: string; email: string }) {
  const token = w.token && /^[\w-]{16,40}$/.test(w.token) ? w.token : crypto.randomBytes(16).toString('base64url');
  const l = current(w.listing);
  db().prepare(
    `INSERT INTO watches (token, listing_id, name, whatsapp, email, price, status, created_at) VALUES (?,?,?,?,?,?,?,?)
     ON CONFLICT(token, listing_id) DO UPDATE SET active = 1, name = COALESCE(NULLIF(excluded.name, ''), name),
     whatsapp = COALESCE(NULLIF(excluded.whatsapp, ''), whatsapp), email = COALESCE(NULLIF(excluded.email, ''), email)`,
  ).run(token, w.listing, w.name || null, w.whatsapp || null, w.email || null, l?.price ?? null, l?.status ?? null, now());
  return token;
}

/** Datos de contacto ya guardados para ese token (para sumar favoritos sin volver a preguntar). */
export const contactOf = (token: string) =>
  db().prepare('SELECT name, whatsapp, email FROM watches WHERE token = ? AND (whatsapp IS NOT NULL OR email IS NOT NULL) LIMIT 1').get(token) as
    { name: string | null; whatsapp: string | null; email: string | null } | undefined;

export const removeWatch = (token: string, listing: number) =>
  db().prepare('UPDATE watches SET active = 0 WHERE token = ? AND listing_id = ?').run(token, listing).changes > 0;

/** Compara cada favorito vigilado con cómo está hoy la propiedad. Se llama al guardar una propiedad, desde el admin y el cron. */
export function checkWatches(listingId?: number) {
  const rows = db().prepare(
    `SELECT w.id, w.listing_id, w.price, w.status FROM watches w WHERE w.active = 1 AND w.listing_id > ? ${listingId ? 'AND w.listing_id = ?' : ''}`,
  ).all(...(listingId ? [PUBLIC_OFFSET, listingId + PUBLIC_OFFSET] : [PUBLIC_OFFSET])) as { id: number; listing_id: number; price: number | null; status: string | null }[];
  let n = 0;
  const t = now();
  tx(() => {
    const ev = db().prepare('INSERT INTO watch_events (watch_id, kind, old_price, new_price, ts) VALUES (?,?,?,?,?)');
    const up = db().prepare('UPDATE watches SET price = ?, status = ? WHERE id = ?');
    for (const w of rows) {
      const l = current(w.listing_id);
      if (!l) continue;
      let kind: WatchEvent | null = null;
      if (w.price && l.price && l.price < w.price * 0.995 && ['activa', 'reservada'].includes(l.status)) kind = 'baja';
      else if (w.status !== l.status) {
        if (l.status === 'reservada') kind = 'reservada';
        else if (l.status === 'vendida' || l.status === 'alquilada') kind = 'vendida';
        else if (l.status === 'activa' && ['reservada', 'pausada', 'vencida', 'rechazada'].includes(w.status ?? '')) kind = 'vuelve';
        else if (['pausada', 'vencida', 'rechazada'].includes(l.status) && ['activa', 'reservada'].includes(w.status ?? '')) kind = 'pausada';
      }
      if (kind) { ev.run(w.id, kind, w.price, l.price, t); n++; }
      if (kind || w.price !== l.price || w.status !== l.status) up.run(l.price, l.status, w.id);
    }
  });
  return n;
}

export function pendingWatchEvents(limit = 200) {
  return db().prepare(
    `SELECT e.id, e.kind, e.old_price, e.new_price, e.ts, w.listing_id, w.name, w.whatsapp, w.email, w.token, l.title,
       COALESCE(l.tipo, a.tipo) tipo, COALESCE(l.barrio, a.barrio) barrio, COALESCE(l.zona, a.zona) zona, COALESCE(l.op, a.op) op
     FROM watch_events e JOIN watches w ON w.id = e.watch_id
     LEFT JOIN listings l ON l.id = w.listing_id - ${PUBLIC_OFFSET} LEFT JOIN listing_archive a ON a.id = w.listing_id - ${PUBLIC_OFFSET}
     WHERE e.sent_at IS NULL AND w.active = 1 AND (l.id IS NOT NULL OR a.id IS NOT NULL) ORDER BY e.ts DESC LIMIT ?`,
  ).all(limit) as {
    id: number; kind: WatchEvent; old_price: number | null; new_price: number | null; ts: number; listing_id: number; name: string | null;
    whatsapp: string | null; email: string | null; token: string; title: string | null; tipo: string; barrio: string | null; zona: string; op: string;
  }[];
}
export const markWatchSent = (id: number) => db().prepare('UPDATE watch_events SET sent_at = ? WHERE id = ?').run(now(), id);

/** Lo que ve la persona en "Mis alertas": sus favoritos vigilados y qué pasó con cada uno. */
export function watchesOf(tokens: string[]) {
  const ok = tokens.filter((t) => /^[\w-]{16,40}$/.test(t)).slice(0, 5);
  if (!ok.length) return [];
  const ws = db().prepare(`SELECT * FROM watches WHERE active = 1 AND token IN (${ok.map(() => '?').join(',')}) ORDER BY created_at DESC`).all(...ok) as
    { id: number; listing_id: number; price: number | null; status: string | null; created_at: number }[];
  return ws.map((w) => ({
    listing: w.listing_id, price: w.price, status: w.status, since: w.created_at,
    events: (db().prepare('SELECT kind, old_price, new_price, ts FROM watch_events WHERE watch_id = ? ORDER BY ts DESC LIMIT 5').all(w.id) as { kind: WatchEvent; old_price: number | null; new_price: number | null; ts: number }[])
      .map((e) => ({ ...e, label: WATCH_LABEL[e.kind] })),
  }));
}

/** El aviso se borró: los que lo seguían se enteran ("la dieron de baja"). */
export function watchesRetired(listingId: number, price: number) {
  const ws = db().prepare('SELECT id FROM watches WHERE active = 1 AND listing_id = ?').all(listingId + PUBLIC_OFFSET) as { id: number }[];
  const ev = db().prepare("INSERT INTO watch_events (watch_id, kind, old_price, new_price, ts) VALUES (?, 'retirada', ?, ?, ?)");
  for (const w of ws) ev.run(w.id, price, price, now());
}
