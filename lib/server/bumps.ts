import 'server-only';
import { db, getSetting, now, tx } from './db';
import { refreshPacks } from './billing';
import { DEFAULT_PLANS, planRefresh, type Plan } from '@/lib/plans';

// Refresh ("subir al principio"): el negocio usa uno y la propiedad vuelve arriba en "Más nuevas" y en el orden
// por relevancia, como si se acabara de publicar. La fecha real de publicación no se toca (la ficha sigue
// diciendo cuándo se publicó); se guarda aparte en listings.bumped_at.
// Primero se gastan los del plan del mes; cuando se acaban, los comprados aparte (no vencen).

const H = 36e5;

/** Primer día del mes actual (hora del servidor), en ms. */
const monthStart = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
};

export type BumpBalance = { included: number; usedPlan: number; leftPlan: number; extra: number; total: number; cooldownH: number };

export function bumpBalance(biz: { id: number; plan: string }): BumpBalance {
  const plan = getSetting<Plan[]>('plans', DEFAULT_PLANS).find((p) => p.id === biz.plan) ?? DEFAULT_PLANS[0];
  const included = planRefresh(plan);
  const usedPlan = (db().prepare("SELECT COUNT(*) n FROM bumps WHERE business_id = ? AND source = 'plan' AND ts >= ?").get(biz.id, monthStart()) as { n: number }).n;
  const extra = (db().prepare('SELECT bump_credits n FROM businesses WHERE id = ?').get(biz.id) as { n: number } | undefined)?.n ?? 0;
  const leftPlan = Math.max(0, included - usedPlan);
  return { included, usedPlan, leftPlan, extra, total: leftPlan + extra, cooldownH: refreshPacks().cooldown_h };
}

/** Cuándo se puede volver a subir cada propiedad (ms), solo las que todavía están en espera. */
export function bumpWaits(bizId: number): Map<number, number> {
  const cd = refreshPacks().cooldown_h * H;
  const rows = db().prepare('SELECT id, bumped_at FROM listings WHERE business_id = ? AND bumped_at > ?').all(bizId, now() - cd) as { id: number; bumped_at: number }[];
  return new Map(rows.map((r) => [r.id, r.bumped_at + cd]));
}

export type BumpResult = 'ok' | 'sin-refresh' | 'espera' | 'no-activa';

/** Sube una propiedad. Se puede llamar dos veces seguidas sin gastar dos (la espera lo frena). */
export function bumpListing(biz: { id: number; plan: string }, listingId: number): BumpResult {
  return tx(() => {
    const l = db().prepare('SELECT id, status, bumped_at FROM listings WHERE id = ? AND business_id = ?').get(listingId, biz.id) as { id: number; status: string; bumped_at: number | null } | undefined;
    if (!l || !['activa', 'reservada'].includes(l.status)) return 'no-activa';
    const t = now();
    const b = bumpBalance(biz);
    if (l.bumped_at && l.bumped_at + b.cooldownH * H > t) return 'espera';
    let source: 'plan' | 'extra';
    if (b.leftPlan > 0) source = 'plan';
    else if (b.extra > 0 && db().prepare('UPDATE businesses SET bump_credits = bump_credits - 1 WHERE id = ? AND bump_credits > 0').run(biz.id).changes) source = 'extra';
    else return 'sin-refresh';
    db().prepare('UPDATE listings SET bumped_at = ? WHERE id = ?').run(t, l.id);
    db().prepare('INSERT INTO bumps (business_id, listing_id, source, ts) VALUES (?,?,?,?)').run(biz.id, l.id, source, t);
    return 'ok';
  });
}
