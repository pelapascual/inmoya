import 'server-only';
import { db, now } from './db';
import { PUBLIC_OFFSET, parseJSON } from './listings';
import { fmtC, zoneName } from '@/lib/data';
import type { Featured } from '@/lib/home-content';
import type { ZoneId } from '@/lib/types';

// Destacados: una propiedad está destacada mientras featured_until esté en el futuro.
// Se destaca de tres maneras: con los destacados del plan (7 días), pagando (30 días) o a mano desde el super admin.
// En la portada salen primero, en el orden que elige el super admin (featured_pos).

export type FeatSource = 'plan' | 'pago' | 'admin';
export const SOURCE_LABEL: Record<FeatSource, string> = { plan: 'Incluido en el plan', pago: 'Pagó el destacado', admin: 'Puesto por inmoya' };

export function logFeatured(listingId: number, action: 'alta' | 'extension' | 'quita' | 'orden', source: FeatSource, until: number | null, author?: string) {
  const b = db().prepare('SELECT business_id FROM listings WHERE id = ?').get(listingId) as { business_id: number } | undefined;
  db().prepare('INSERT INTO featured_log (listing_id, business_id, action, source, until, author, ts) VALUES (?,?,?,?,?,?,?)').run(
    listingId, b?.business_id ?? null, action, source, until, author ?? null, now(),
  );
}

export type FeatRow = {
  id: number; title: string | null; tipo: string; op: string; zona: string; barrio: string | null; price: number; dorms: number; m2: number;
  photos: string; status: string; featured_until: number; featured_pos: number | null; business_id: number; b_name: string; b_slug: string;
  b_plan: string; b_whatsapp: string | null; b_status: string; source: FeatSource | null; since: number | null;
};

const BASE = `SELECT l.id, l.title, l.tipo, l.op, l.zona, l.barrio, l.price, l.dorms, l.m2, l.photos, l.status, l.featured_until, l.featured_pos,
    l.business_id, b.name b_name, b.slug b_slug, b.plan b_plan, b.whatsapp b_whatsapp, b.status b_status,
    (SELECT source FROM featured_log f WHERE f.listing_id = l.id AND f.action IN ('alta','extension') ORDER BY f.ts DESC LIMIT 1) source,
    (SELECT MIN(ts) FROM featured_log f WHERE f.listing_id = l.id AND f.action = 'alta' AND f.ts > COALESCE((SELECT MAX(ts) FROM featured_log q WHERE q.listing_id = l.id AND q.action = 'quita'), 0)) since,
    (SELECT COUNT(*) FROM charges c WHERE c.listing_id = l.id AND c.kind IN ('destacado','aviso_dest') AND c.status = 'pagado') paid
  FROM listings l JOIN businesses b ON b.id = l.business_id`;

// Para los destacados de antes del historial: si hay un cobro pagado, fue pago; si no, del plan.
const fix = (r: FeatRow & { paid: number }): FeatRow => ({ ...r, source: r.source ?? (r.paid ? 'pago' : 'plan') });

export const ORDER = 'ORDER BY COALESCE(l.featured_pos, 1e9), l.featured_until DESC';

/** Destacados vigentes, en el orden de la portada. */
export function activeFeatured(): FeatRow[] {
  return (db().prepare(`${BASE} WHERE l.featured_until > ? ${ORDER}`).all(now()) as unknown as (FeatRow & { paid: number })[]).map(fix);
}

/** Los que vencieron en los últimos días: para ofrecerles renovar. */
export function expiredFeatured(days = 45): FeatRow[] {
  const t = now();
  return (db().prepare(`${BASE} WHERE l.featured_until <= ? AND l.featured_until > ? ORDER BY l.featured_until DESC LIMIT 100`).all(t, t - days * 864e5) as unknown as (FeatRow & { paid: number })[]).map(fix);
}

export const isLive = (r: Pick<FeatRow, 'status' | 'b_status'>) => ['activa', 'reservada'].includes(r.status) && r.b_status === 'activo';

export const featTitle = (r: Pick<FeatRow, 'title' | 'tipo' | 'dorms'>) =>
  r.title || `${r.tipo === 'Depto' ? 'Departamento' : r.tipo}${r.dorms ? ` de ${r.dorms} dorm.` : ''}`;

/** Tarjetas de la franja "Destacados" de la portada: primero las propiedades destacadas de verdad, después las cargadas a mano. */
export function homeFeatured(manual: Featured[], max = 6): Featured[] {
  let real: Featured[] = [];
  try {
    real = activeFeatured().filter(isLive).slice(0, max).map((r) => {
      const photo = parseJSON<string[]>(r.photos, [])[0];
      const where = r.barrio || zoneName(r.zona as ZoneId);
      return {
        kind: `${r.tipo === 'Depto' ? 'Departamento' : r.tipo} en ${r.op === 'venta' ? 'venta' : 'alquiler'}`,
        zone: r.zona as ZoneId, where, title: featTitle(r),
        price: r.price ? fmtC(r.price, r.op === 'venta' ? 'USD' : 'ARS') + (r.op === 'alquiler' ? '/mes' : '') : 'Consultar',
        detail: [r.dorms ? `${r.dorms} dorm.` : '', r.m2 ? `${Math.round(r.m2)} m²` : ''].filter(Boolean).join(' · '),
        by: r.b_name, link: `/propiedad/${PUBLIC_OFFSET + r.id}`, ...(photo ? { photo } : {}),
      };
    });
  } catch (e) {
    console.error('[destacados]', e);
  }
  return [...real, ...manual].slice(0, Math.max(max, real.length));
}
