import 'server-only';
import { db, getSetting, setSetting } from './db';

// Precios de lanzamiento (aprobados por Pela, 13/12/2026). Todo se edita o se apaga en Super admin → Planes y precios.
// - Socio fundador: las primeras N inmobiliarias tienen plan Full gratis hasta una fecha y después X% off congelado por M meses.
// - Plan gratis: las inmobiliarias sin plan pueden tener hasta N avisos publicados sin pagar.
// - Dueños: el primer aviso es gratis por N días.

export type Launch = {
  founder_on: boolean; founder_cap: number; founder_until: string; founder_pct: number; founder_months: number; founder_plan: string;
  free_on: boolean; free_limit: number; owner_free_on: boolean; owner_free_days: number;
  /** Si los negocios pueden destacar avisos ellos mismos (Pela, 21/12: no; destaca solo el super admin). */
  biz_feature: boolean;
};
export const DEFAULT_LAUNCH: Launch = {
  founder_on: true, founder_cap: 50, founder_until: '2027-03-31', founder_pct: 50, founder_months: 12, founder_plan: 'full',
  free_on: true, free_limit: 5, owner_free_on: true, owner_free_days: 60, biz_feature: false,
};
export const launch = (): Launch => ({ ...DEFAULT_LAUNCH, ...getSetting<Partial<Launch>>('launch', {}) });
export const saveLaunch = (l: Launch) => setSetting('launch', l);

export type Founder = { at: number; plan: string; pct: number; free_until: number; months: number };
const DAY = 864e5;
const endOf = (ymd: string) => new Date(`${ymd}T23:59:59-03:00`).getTime();

export function founderOf(settings: string | null | undefined): Founder | null {
  try { return (JSON.parse(settings || '{}') as { founder?: Founder }).founder ?? null; } catch { return null; }
}
export const foundersCount = () => (db().prepare("SELECT COUNT(*) n FROM businesses WHERE settings LIKE '%\"founder\":{%'").get() as { n: number }).n;
export function founderSlots() {
  const l = launch();
  const used = foundersCount();
  const open = l.founder_on && Date.now() < endOf(l.founder_until);
  return { open: open && used < l.founder_cap, left: Math.max(0, l.founder_cap - used), used, cap: l.founder_cap, until: l.founder_until, pct: l.founder_pct, months: l.founder_months };
}

// Bonificación del canon (la da el super admin a quien quiera) o cobro en canje (con un % extra sobre el precio).
export type Bonus = { mode: 'bonif' | 'canje'; pct: number; canje_pct: number; canje_what: string; until: number | null; note: string; at: number };
export function bonusOf(settings: string | null | undefined, t = Date.now()): Bonus | null {
  try {
    const b = (JSON.parse(settings || '{}') as { bonus?: Bonus }).bonus;
    return b && (!b.until || t <= b.until) ? b : null;
  } catch { return null; }
}

/** Lo que le toca a un negocio por su plan este mes: plata (cash), valor en canje y por qué. */
export function planCost(settings: string | null | undefined, planId: string, listPrice: number, t = Date.now()) {
  let base = listPrice;
  let why = '';
  const f = founderOf(settings);
  if (f && t < f.free_until) return { cash: 0, canje: 0, why: 'socio fundador' };
  if (f && t < f.free_until + f.months * 30 * DAY) { base = Math.round(listPrice * (1 - f.pct / 100)); why = 'socio fundador'; }
  const b = bonusOf(settings, t);
  if (b?.mode === 'canje') return { cash: 0, canje: Math.round(base * (1 + b.canje_pct / 100)), why: `canje${b.canje_what ? ': ' + b.canje_what : ''}` };
  if (b?.mode === 'bonif' && b.pct > 0) return { cash: Math.round(base * (1 - Math.min(100, b.pct) / 100)), canje: 0, why: b.pct >= 100 ? 'bonificado' : `${b.pct}% bonificado` };
  return { cash: base, canje: 0, why };
}

/** Precio mensual en plata (gratis o con descuento si es socio fundador o tiene bonificación; 0 si paga en canje). */
export const planPriceFor = (settings: string | null | undefined, planId: string, listPrice: number, t = Date.now()) => planCost(settings, planId, listPrice, t).cash;

/** Alta como socio fundador: plan Full sin costo hasta la fecha. Devuelve false si no hay cupo. */
export function joinFounder(bizId: number) {
  const s = founderSlots();
  if (!s.open) return false;
  const l = launch();
  const b = db().prepare('SELECT settings, kind FROM businesses WHERE id = ?').get(bizId) as { settings: string; kind: string } | undefined;
  if (!b || b.kind !== 'inmobiliaria' || founderOf(b.settings)) return false;
  const free_until = endOf(l.founder_until);
  const st = JSON.parse(b.settings || '{}');
  st.founder = { at: Date.now(), plan: l.founder_plan, pct: l.founder_pct, free_until, months: l.founder_months } satisfies Founder;
  db().prepare('UPDATE businesses SET plan = ?, plan_until = ?, settings = ? WHERE id = ?').run(l.founder_plan, free_until, JSON.stringify(st), bizId);
  return true;
}

export function dropFounder(bizId: number) {
  const b = db().prepare('SELECT settings FROM businesses WHERE id = ?').get(bizId) as { settings: string } | undefined;
  if (!b) return;
  const st = JSON.parse(b.settings || '{}');
  delete st.founder;
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(st), bizId);
}

/** Cuántos avisos puede tener publicados una inmobiliaria sin plan (plan gratis). */
export const freeCap = (kind: string) => { const l = launch(); return l.free_on && kind === 'inmobiliaria' ? l.free_limit : 0; };

/** ¿Este dueño todavía tiene su primer aviso gratis? */
export function ownerFreeAvailable(bizId: number, kind: string) {
  const l = launch();
  if (!l.owner_free_on || kind !== 'particular') return false;
  const n = (db().prepare("SELECT COUNT(*) n FROM charges WHERE business_id = ? AND kind IN ('aviso','aviso_dest','renov') AND status != 'anulado'").get(bizId) as { n: number }).n;
  return n === 0;
}
