import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { DATA_DIR, db, getSetting, now, tx } from './db';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { activateBanner } from './banners';
import { logFeatured } from './featured';
import { planCost } from './launch';

// Cobros de inmoya. Hoy: transferencia a un alias (Lemon) con comprobante y aprobación manual.
// Mercado Pago queda armado (lib/server/mp.ts) y se prende desde el super admin cuando haya credenciales.

export type Charge = {
  id: number; business_id: number; kind: ChargeKind; concept: string; amount: number; status: ChargeStatus;
  listing_id: number | null; period: string | null; meta: string | null; due_at: number | null; method: string | null;
  receipt: string | null; note: string | null; reject_reason: string | null; mp_id: string | null;
  informed_at: number | null; paid_at: number | null; created_at: number;
};
export type ChargeKind = 'plan' | 'aviso' | 'aviso_dest' | 'renov' | 'destacado' | 'publicidad' | 'refresh' | 'gestion' | 'otro';
export type ChargeStatus = 'pendiente' | 'informado' | 'pagado' | 'rechazado' | 'anulado';

export const CHARGE_STATUS: Record<ChargeStatus, string> = {
  pendiente: 'A pagar', informado: 'Comprobante enviado', pagado: 'Pagado', rechazado: 'Comprobante rechazado', anulado: 'Anulado',
};

export type Prices = { aviso: number; aviso_dest: number; renov: number; destacado: number; refresh_s: number; refresh_l: number; gestion: number; gestion_off: number; gestion_trial: number };
// gestion: precio de lista del abono mensual de inmoya Gestión (Pela, 13 dic 2026: $ 200.000 con 50% off de lanzamiento);
// gestion_off: descuento en % (0 = sin descuento); gestion_trial: días de prueba gratis.
export const DEFAULT_PRICES: Prices = { aviso: 3000, aviso_dest: 9500, renov: 3000, destacado: 3000, refresh_s: 3000, refresh_l: 7500, gestion: 200000, gestion_off: 50, gestion_trial: 30 };
/** Packs de refresh que se compran aparte (cantidad y precio se editan en Super admin → Cobros). */
export type RefreshPacks = { s: number; l: number; cooldown_h: number };
export const DEFAULT_PACKS: RefreshPacks = { s: 10, l: 30, cooldown_h: 24 };
export const refreshPacks = (): RefreshPacks => ({ ...DEFAULT_PACKS, ...getSetting<Partial<RefreshPacks>>('refresh_packs', {}) });
export const prices = () => ({ ...DEFAULT_PRICES, ...getSetting<Partial<Prices>>('prices', {}) });
/** Abono de inmoya Gestión: precio de lista, descuento y lo que se cobra. */
export function gestionPrice() {
  const p = prices();
  const off = Math.max(0, Math.min(100, p.gestion_off || 0));
  return { list: p.gestion, off, final: Math.round((p.gestion * (100 - off)) / 100) };
}

/**
 * inmoya Gestión bonificada por el super admin a un negocio (Super admin → Bonificaciones). pct 100 = de regalo
 * (gestion_status 'cortesia'); menos de 100 = paga el abono con ese % menos. until vacío = sin vencimiento.
 */
export type GBonus = { pct: number; until: number | null; note: string; at: number };
export function gestionBonusOf(settings: string | null | undefined, t = Date.now()): GBonus | null {
  try {
    const b = (JSON.parse(settings || '{}') as { gbonus?: GBonus }).gbonus;
    return b && b.pct > 0 && (!b.until || t <= b.until) ? b : null;
  } catch { return null; }
}
/** Abono de Gestión para un negocio en particular: el de lista, con el descuento de lanzamiento y su bonificación si tiene. */
export function gestionPriceFor(settings: string | null | undefined, t = Date.now()) {
  const g = gestionPrice();
  const b = gestionBonusOf(settings, t);
  if (!b) return { ...g, bonus: 0 };
  const final = Math.round((g.final * (100 - Math.min(100, b.pct))) / 100);
  return { list: g.list, off: g.list ? Math.round((1 - final / g.list) * 100) : 0, final, bonus: b.pct };
}

export type PayInfo = { alias: string; holder: string; bank: string; cvu: string; cuit: string; mp_on: boolean; due_days: number };
export const payInfo = (): PayInfo => ({ alias: '', holder: '', bank: 'Lemon', cvu: '', cuit: '', mp_on: false, due_days: 10, ...getSetting<Partial<PayInfo>>('pay', {}) });

const DAY = 864e5;
const MONTH = 30 * DAY;
/** Página donde se paga un cobro: los de inmoya Gestión tienen la suya. */
export const payPath = (kind?: string | null) => (kind === 'gestion' ? '/gestion/pagos' : '/panel/pagos');
export const money = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR');

export function createCharge(c: { bizId: number; kind: ChargeKind; concept: string; amount: number; listingId?: number | null; period?: string | null; meta?: unknown; dueDays?: number }) {
  const due = now() + (c.dueDays ?? payInfo().due_days) * DAY;
  const r = db().prepare(
    `INSERT INTO charges (business_id, kind, concept, amount, listing_id, period, meta, due_at, created_at) VALUES (?,?,?,?,?,?,?,?,?)
     ON CONFLICT DO NOTHING`,
  ).run(c.bizId, c.kind, c.concept.slice(0, 160), Math.max(0, Math.round(c.amount)), c.listingId ?? null, c.period ?? null, c.meta == null ? null : JSON.stringify(c.meta), due, now());
  return r.changes ? Number(r.lastInsertRowid) : 0;
}

/** Marca un cobro como pagado y activa lo que se pagó. Se puede llamar dos veces sin duplicar nada. */
export function approveCharge(id: number, method: string, ref?: string) {
  return tx(() => {
    const c = db().prepare('SELECT * FROM charges WHERE id = ?').get(id) as Charge | undefined;
    if (!c || c.status === 'pagado' || c.status === 'anulado') return false;
    db().prepare("UPDATE charges SET status = 'pagado', method = ?, mp_id = COALESCE(?, mp_id), paid_at = ?, reject_reason = NULL WHERE id = ?").run(method, ref ?? null, now(), id);
    applyEffect(c);
    return true;
  });
}

function applyEffect(c: Charge) {
  const t = now();
  if ((c.kind === 'aviso' || c.kind === 'aviso_dest' || c.kind === 'renov') && c.listing_id) {
    const l = db().prepare('SELECT l.status, l.paid_until, b.verified FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.id = ?').get(c.listing_id) as { status: string; paid_until: number | null; verified: number } | undefined;
    if (!l) return;
    const days = (c.meta ? (JSON.parse(c.meta) as { days?: number }).days : 0) || 30;
    const until = Math.max(t, l.paid_until ?? 0) + days * DAY;
    const live = ['activa', 'reservada'].includes(l.status);
    const status = live ? l.status : l.verified ? 'activa' : 'revision';
    db().prepare('UPDATE listings SET paid_until = ?, status = ?, published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ?').run(until, status, t, t, c.listing_id);
    if (c.kind === 'aviso_dest') {
      db().prepare('UPDATE listings SET featured_until = ? WHERE id = ?').run(until, c.listing_id);
      logFeatured(c.listing_id, 'alta', 'pago', until);
    }
  }
  if (c.kind === 'destacado' && c.listing_id) {
    const l = db().prepare('SELECT featured_until FROM listings WHERE id = ?').get(c.listing_id) as { featured_until: number | null } | undefined;
    if (l) {
      const until = Math.max(t, l.featured_until ?? 0) + MONTH;
      db().prepare('UPDATE listings SET featured_until = ? WHERE id = ?').run(until, c.listing_id);
      logFeatured(c.listing_id, (l.featured_until ?? 0) > t ? 'extension' : 'alta', 'pago', until);
    }
  }
  if (c.kind === 'refresh') {
    const meta = c.meta ? (JSON.parse(c.meta) as { n?: number }) : {};
    if (meta.n && meta.n > 0) db().prepare('UPDATE businesses SET bump_credits = bump_credits + ? WHERE id = ?').run(Math.round(meta.n), c.business_id);
  }
  if (c.kind === 'publicidad') {
    const meta = c.meta ? (JSON.parse(c.meta) as { banner?: number }) : {};
    if (meta.banner) activateBanner(meta.banner);
  }
  if (c.kind === 'gestion') {
    const b = db().prepare('SELECT gestion_until FROM businesses WHERE id = ?').get(c.business_id) as { gestion_until: number | null };
    const until = Math.max(t, b.gestion_until ?? 0) + MONTH;
    db().prepare("UPDATE businesses SET gestion_status = 'activa', gestion_until = ? WHERE id = ?").run(until, c.business_id);
  }
  if (c.kind === 'plan') {
    const meta = c.meta ? (JSON.parse(c.meta) as { plan?: string }) : {};
    const b = db().prepare('SELECT plan_until FROM businesses WHERE id = ?').get(c.business_id) as { plan_until: number | null };
    const until = Math.max(t, b.plan_until ?? 0) + MONTH;
    if (meta.plan) db().prepare('UPDATE businesses SET plan = ?, plan_until = ? WHERE id = ?').run(meta.plan, until, c.business_id);
    else db().prepare('UPDATE businesses SET plan_until = ? WHERE id = ?').run(until, c.business_id);
    // Si estaba pausado por falta de pago, vuelve todo a estar publicado.
    db().prepare("UPDATE listings SET status = 'activa', paused_by = NULL, updated_at = ? WHERE business_id = ? AND paused_by = 'impago' AND status = 'pausada'").run(t, c.business_id);
  }
}

/** Avisos pagos que pasaron los 30 días: quedan "vencidos" hasta que renueven. */
export function expireListings() {
  return db().prepare("UPDATE listings SET status = 'vencida', updated_at = ? WHERE paid_until IS NOT NULL AND paid_until < ? AND status IN ('activa','reservada','revision')").run(now(), now()).changes;
}

/**
 * Planes impagos: si pasaron los días de gracia desde que venció el plan, se pausan los avisos que dependen del plan
 * (los avisos sueltos pagados aparte siguen). Vuelven solos cuando entra el pago. Solo si el interruptor está prendido.
 */
export function pauseUnpaid(graceDays: number) {
  const t = now();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const free = getSetting<string[]>('free_plans', []);
  const bizs = db().prepare("SELECT id, plan, plan_until FROM businesses WHERE status = 'activo' AND plan_until IS NOT NULL AND plan_until < ?").all(t - graceDays * DAY) as { id: number; plan: string }[];
  const paused: number[] = [];
  for (const b of bizs) {
    const p = plans.find((x) => x.id === b.plan);
    if (!p || !p.price || free.includes(p.id)) continue;
    const n = db().prepare(
      "UPDATE listings SET status = 'pausada', paused_by = 'impago', updated_at = ? WHERE business_id = ? AND status IN ('activa','reservada') AND (paid_until IS NULL OR paid_until < ?)",
    ).run(t, b.id, t).changes;
    if (n) paused.push(b.id);
  }
  return paused;
}

/** Cuota mensual de cada negocio con plan pago (una sola por mes, aunque se toque dos veces). */
export function monthlyPlanCharges(period = new Date().toISOString().slice(0, 7)) {
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const free = getSetting<string[]>('free_plans', []);
  const bizs = db().prepare("SELECT id, plan, settings FROM businesses WHERE status = 'activo'").all() as { id: number; plan: string; settings: string }[];
  const [y, m] = period.split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  let n = 0;
  for (const b of bizs) {
    const p = plans.find((x) => x.id === b.plan);
    if (!p || !p.price || free.includes(p.id)) continue;
    const sub = (() => { try { return (JSON.parse(b.settings || '{}') as { mp_sub?: { status?: string } }).mp_sub; } catch { return undefined; } })();
    if (sub?.status === 'authorized') continue; // la cuota la genera el débito automático cuando entra
    const c = planCost(b.settings, p.id, p.price, new Date(y, m - 1, 1).getTime());
    if (!c.cash) {
      // Fundador en su período gratis, 100% bonificado o canje: no se cobra en plata, se anota y el plan sigue vivo.
      if (c.why !== 'socio fundador' && !db().prepare("SELECT 1 FROM bonus_log WHERE business_id = ? AND period = ? AND COALESCE(plan, '') != 'gestion'").get(b.id, period)) {
        db().prepare('INSERT INTO bonus_log (business_id, period, plan, list_price, cash, canje, why, ts) VALUES (?,?,?,?,?,?,?,?)').run(b.id, period, p.id, p.price, 0, c.canje, c.why, now());
        const pu = (db().prepare('SELECT plan_until FROM businesses WHERE id = ?').get(b.id) as { plan_until: number | null }).plan_until;
        db().prepare('UPDATE businesses SET plan_until = ? WHERE id = ?').run(Math.max(now(), pu ?? 0) + MONTH, b.id);
      }
      continue;
    }
    if (c.cash < p.price && c.why && !db().prepare("SELECT 1 FROM bonus_log WHERE business_id = ? AND period = ? AND COALESCE(plan, '') != 'gestion'").get(b.id, period))
      db().prepare('INSERT INTO bonus_log (business_id, period, plan, list_price, cash, canje, why, ts) VALUES (?,?,?,?,?,?,?,?)').run(b.id, period, p.id, p.price, c.cash, 0, c.why, now());
    if (createCharge({ bizId: b.id, kind: 'plan', concept: `Plan ${p.name} · ${label}${c.why ? ` (${c.why})` : ''}`, amount: c.cash, period, meta: { plan: p.id } })) n++;
  }
  // inmoya Gestión: abono aparte para los que lo contrataron (la prueba gratis no genera cuota).
  // Con bonificación del super admin paga menos (y si queda en 0 no se le genera cobro: se anota y se le extiende el mes).
  const gpr = gestionPrice();
  if (gpr.final > 0) {
    const ges = db().prepare("SELECT id, settings, gestion_until FROM businesses WHERE status = 'activo' AND gestion_status = 'activa'").all() as { id: number; settings: string; gestion_until: number | null }[];
    for (const b of ges) {
      // Con meses de regalo (o pagado por adelantado) no se genera la cuota mientras le queden más de 20 días.
      if ((b.gestion_until ?? 0) > now() + 20 * DAY) {
        const gift = (() => { try { return (JSON.parse(b.settings || '{}') as { ggift?: { until: number } }).ggift; } catch { return undefined; } })();
        if (gift && gift.until >= (b.gestion_until ?? 0) - DAY && !db().prepare("SELECT 1 FROM bonus_log WHERE business_id = ? AND period = ? AND plan = 'gestion'").get(b.id, period))
          db().prepare('INSERT INTO bonus_log (business_id, period, plan, list_price, cash, canje, why, ts) VALUES (?,?,?,?,?,?,?,?)').run(b.id, period, 'gestion', gpr.final, 0, 0, 'Gestión: meses de regalo', now());
        continue;
      }
      const g = gestionPriceFor(b.settings, new Date(y, m - 1, 1).getTime());
      const fresh = !!g.bonus && !db().prepare("SELECT 1 FROM bonus_log WHERE business_id = ? AND period = ? AND plan = 'gestion'").get(b.id, period);
      if (fresh) db().prepare('INSERT INTO bonus_log (business_id, period, plan, list_price, cash, canje, why, ts) VALUES (?,?,?,?,?,?,?,?)').run(b.id, period, 'gestion', gpr.final, g.final, 0, `Gestión ${g.bonus >= 100 ? 'de regalo' : `${g.bonus}% bonificada`}`, now());
      if (!g.final) {
        if (fresh) db().prepare('UPDATE businesses SET gestion_until = ? WHERE id = ?').run(Math.max(now(), (db().prepare('SELECT gestion_until u FROM businesses WHERE id = ?').get(b.id) as { u: number | null }).u ?? 0) + MONTH, b.id);
        continue;
      }
      if (createCharge({ bizId: b.id, kind: 'gestion', concept: `inmoya Gestión · ${label}${g.bonus ? ` (${g.bonus}% bonificado)` : gpr.off ? ` (${gpr.off}% off)` : ''}`, amount: g.final, period })) n++;
    }
  }
  // Gestión de regalo (cortesía): no se cobra, pero queda en el historial de bonificaciones de cada mes.
  const gifts = db().prepare("SELECT id FROM businesses WHERE status = 'activo' AND gestion_status = 'cortesia' AND (gestion_until IS NULL OR gestion_until > ?)").all(now()) as { id: number }[];
  for (const b of gifts) {
    if (!db().prepare("SELECT 1 FROM bonus_log WHERE business_id = ? AND period = ? AND plan = 'gestion'").get(b.id, period))
      db().prepare('INSERT INTO bonus_log (business_id, period, plan, list_price, cash, canje, why, ts) VALUES (?,?,?,?,?,?,?,?)').run(b.id, period, 'gestion', gpr.final, 0, 0, 'Gestión de regalo', now());
  }
  return n;
}

export function statement(bizId: number) {
  const rows = db().prepare("SELECT * FROM charges WHERE business_id = ? AND status != 'anulado' ORDER BY created_at DESC LIMIT 100").all(bizId) as unknown as Charge[];
  const owed = rows.filter((r) => r.status === 'pendiente' || r.status === 'rechazado' || r.status === 'informado');
  const debt = owed.reduce((a, r) => a + r.amount, 0);
  const overdue = owed.filter((r) => r.status !== 'informado' && r.due_at && r.due_at < now()).reduce((a, r) => a + r.amount, 0);
  const paid = rows.filter((r) => r.status === 'pagado').reduce((a, r) => a + r.amount, 0);
  return { rows, owed, debt, overdue, paid };
}

/** Número argentino a formato de WhatsApp (549 + característica + número). */
export function waNumber(raw: string | null) {
  let d = (raw ?? '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  if (!d.startsWith('54')) d = '54' + d;
  if (!d.startsWith('549')) {
    // El 15 de los celulares solo se saca si está (característica + 15 + número = 12 dígitos). Sin esto, 261 555 1234 se rompía.
    const r = d.slice(2);
    d = '549' + (r.length === 12 ? r.replace(/^(\d{2,4})15/, '$1') : r);
  }
  return d;
}

export function statementText(biz: { id: number; name: string }, site = process.env.SITE_URL || 'https://inmoya.com.ar') {
  const s = statement(biz.id);
  const p = payInfo();
  const fecha = new Date().toLocaleDateString('es-AR');
  const lines = s.owed.map((r) => `• ${r.concept}: ${money(r.amount)}${r.status === 'informado' ? ' (comprobante en revisión)' : r.due_at && r.due_at < now() ? ' (vencido)' : ''}`);
  if (!lines.length) return `¡Hola ${biz.name}! Al ${fecha} tu cuenta en inmoya está al día. ¡Gracias!`;
  return [
    `¡Hola ${biz.name}! Te paso tu estado de cuenta de inmoya al ${fecha}:`,
    '',
    ...lines,
    '',
    `Total a pagar: ${money(s.debt)}`,
    p.alias ? `Podés transferir al alias *${p.alias}*${p.holder ? ` (${p.holder}${p.bank ? ', ' + p.bank : ''})` : ''}.` : '',
    `Después subí el comprobante en ${site.replace(/\/$/, '')}/panel/pagos y listo.`,
    '¡Gracias!',
    '',
    `Tip: instalá la app de inmoya en tu celu y enterate de cada consulta al instante: ${site.replace(/\/$/, '')}/panel?instalar=1`,
  ].filter((l, i, a) => l || a[i - 1]).join('\n');
}

export function waLink(phone: string | null, text: string) {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

// ——— Comprobantes (privados: nunca se sirven por /media) ———
const RECEIPTS = path.join(DATA_DIR, 'privado', 'comprobantes');

export async function saveReceipt(bizId: number, chargeId: number, buf: Buffer) {
  const dir = path.join(RECEIPTS, String(bizId));
  fs.mkdirSync(dir, { recursive: true });
  if (buf.subarray(0, 5).toString() === '%PDF-') {
    const f = `${chargeId}-${Date.now()}.pdf`;
    fs.writeFileSync(path.join(dir, f), buf);
    return `${bizId}/${f}`;
  }
  const f = `${chargeId}-${Date.now()}.webp`;
  await sharp(buf, { failOn: 'error' }).rotate().resize({ width: 1600, height: 2400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toFile(path.join(dir, f));
  return `${bizId}/${f}`;
}

export function readReceipt(rel: string) {
  if (!/^\d+\/\d+-\d+\.(webp|pdf)$/.test(rel)) return null;
  const p = path.join(RECEIPTS, rel);
  return fs.existsSync(p) ? { buf: fs.readFileSync(p), type: rel.endsWith('.pdf') ? 'application/pdf' : 'image/webp' } : null;
}
