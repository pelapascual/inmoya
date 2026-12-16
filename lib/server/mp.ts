import 'server-only';
import crypto from 'node:crypto';
import { db, now, getSetting } from './db';
import { approveCharge, createCharge, payInfo, payPath, type Charge } from './billing';
import { mpToken, mpSecret, mpConf } from './payconf';
import { onPaid } from './afterpay';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { founderOf, planPriceFor } from './launch';

// Mercado Pago. Queda apagado hasta que se cargue la credencial (Super admin → Cobro automático) y se prenda el interruptor.
// - Pago único (Checkout Pro): avisos, destacados, refresh, publicidad, cuotas sueltas.
// - Débito automático (suscripciones / preapproval): la cuota mensual de los planes.
// Cuando entra un pago, Mercado Pago avisa a /api/pagos/mp; consultamos el pago con nuestra credencial
// (no confiamos en lo que llega) y activamos lo pagado al instante.

const API = 'https://api.mercadopago.com';
const site = () => (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');

export const mpConfigured = () => !!mpToken();
export const mpEnabled = () => mpConfigured() && payInfo().mp_on;
export const subsEnabled = () => mpConfigured() && mpConf().subs_on;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API + path, {
    ...init,
    headers: { authorization: `Bearer ${mpToken()}`, 'content-type': 'application/json', ...(init?.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error(`Mercado Pago respondió ${r.status}${t ? ': ' + t.slice(0, 200) : ''}`);
  }
  return (await r.json()) as T;
}

/** Prueba la credencial: devuelve el nombre de la cuenta. */
export async function mpWhoAmI() {
  const u = await call<{ id: number; nickname?: string; email?: string; site_id?: string }>('/users/me');
  return `${u.nickname ?? u.id}${u.site_id ? ' (' + u.site_id + ')' : ''}`;
}

/** Link de pago para un cobro. */
export async function mpCheckoutUrl(c: Charge) {
  if (!mpEnabled()) throw new Error('Mercado Pago no está activo');
  const pref = await call<{ init_point: string }>('/checkout/preferences', {
    method: 'POST',
    headers: { 'x-idempotency-key': `iy-charge-${c.id}-${c.amount}` },
    body: JSON.stringify({
      items: [{ id: String(c.id), title: c.concept, quantity: 1, unit_price: c.amount, currency_id: 'ARS' }],
      external_reference: String(c.id),
      notification_url: `${site()}/api/pagos/mp`,
      back_urls: { success: `${site()}${payPath(c.kind)}?ok=mp`, pending: `${site()}${payPath(c.kind)}?ok=mp-pend`, failure: `${site()}${payPath(c.kind)}?ok=mp-error` },
      auto_return: 'approved',
      statement_descriptor: 'INMOYA',
    }),
  });
  return pref.init_point;
}

/** Verifica la firma del aviso (x-signature) cuando hay clave secreta cargada. Sin clave, igual consultamos el pago con la credencial. */
export function mpSignatureOk(dataId: string, xSignature: string | null, xRequestId: string | null) {
  const secret = mpSecret();
  if (!secret) return true;
  if (!xSignature) return false;
  const parts = Object.fromEntries(xSignature.split(',').map((p) => p.trim().split('=') as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const id = /^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
  let manifest = `id:${id};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${parts.ts};`;
  const h = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(parts.v1)); } catch { return false; }
}

/** Pago único aprobado → se aprueba el cobro. */
export async function mpHandlePayment(paymentId: string) {
  if (!mpConfigured() || !/^\d+$/.test(paymentId)) return 'ignorado';
  const p = await call<{ status: string; external_reference: string | null; transaction_amount: number; currency_id: string; metadata?: { preapproval_id?: string } }>(`/v1/payments/${paymentId}`);
  if (!p.external_reference || !/^\d+$/.test(p.external_reference)) return 'sin referencia';
  const id = Number(p.external_reference);
  const c = db().prepare('SELECT * FROM charges WHERE id = ?').get(id) as Charge | undefined;
  if (!c) return 'sin cobro';
  if (p.status !== 'approved') return p.status;
  if (p.currency_id !== 'ARS' || p.transaction_amount + 0.5 < c.amount) return 'monto distinto';
  if (approveCharge(id, 'mercadopago', paymentId)) onPaid(id);
  return 'aprobado';
}

// ——— Débito automático de planes ———

export type Sub = { id: string; status: string; plan: string; amount: number; email: string; updated: number; last_pay?: number };
export const SUB_STATUS: Record<string, string> = {
  pending: 'Esperando que lo confirmes en Mercado Pago', authorized: 'Activo', paused: 'Pausado', cancelled: 'Cancelado',
};

function bizSettings(bizId: number) {
  const r = db().prepare('SELECT settings FROM businesses WHERE id = ?').get(bizId) as { settings: string } | undefined;
  try { return JSON.parse(r?.settings || '{}') as Record<string, unknown>; } catch { return {}; }
}
export function subOf(bizId: number): Sub | null {
  return (bizSettings(bizId).mp_sub as Sub | undefined) ?? null;
}
function setSub(bizId: number, sub: Sub | null) {
  const s = bizSettings(bizId);
  if (sub) s.mp_sub = sub; else delete s.mp_sub;
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(s), bizId);
}
const plansNow = () => getSetting<Plan[]>('plans', DEFAULT_PLANS);

/** Crea la suscripción mensual del plan y devuelve el link para que el negocio la confirme en Mercado Pago. */
export async function mpSubscribe(bizId: number, planId: string, email: string) {
  if (!subsEnabled()) throw new Error('El débito automático no está activo');
  const plan = plansNow().find((p) => p.id === planId && p.price > 0);
  if (!plan) throw new Error('Plan inválido');
  const prev = subOf(bizId);
  if (prev && ['authorized', 'pending'].includes(prev.status)) await mpCancelSub(bizId).catch(() => {});
  const st = (db().prepare('SELECT settings FROM businesses WHERE id = ?').get(bizId) as { settings: string } | undefined)?.settings;
  const f = founderOf(st);
  const startAt = f && f.free_until > Date.now() ? f.free_until : Date.now();
  const amount = planPriceFor(st, plan.id, plan.price, startAt + 1);
  const r = await call<{ id: string; init_point: string; status: string }>('/preapproval', {
    method: 'POST',
    body: JSON.stringify({
      reason: `inmoya · Plan ${plan.name}`,
      external_reference: `biz-${bizId}-${plan.id}`,
      payer_email: email,
      back_url: `${site()}/panel/plan?ok=mp-sub`,
      notification_url: `${site()}/api/pagos/mp`,
      auto_recurring: { frequency: 1, frequency_type: 'months', transaction_amount: amount, currency_id: 'ARS', ...(startAt > Date.now() ? { start_date: new Date(startAt).toISOString() } : {}) },
      status: 'pending',
    }),
  });
  setSub(bizId, { id: r.id, status: r.status || 'pending', plan: plan.id, amount, email, updated: now() });
  return r.init_point;
}

export async function mpCancelSub(bizId: number) {
  const s = subOf(bizId);
  if (!s) return;
  await call(`/preapproval/${s.id}`, { method: 'PUT', body: JSON.stringify({ status: 'cancelled' }) });
  setSub(bizId, { ...s, status: 'cancelled', updated: now() });
}

const bizFromRef = (ref: string | null | undefined) => {
  const m = ref?.match(/^biz-(\d+)-([a-z]+)$/);
  return m ? { bizId: Number(m[1]), plan: m[2] } : null;
};

/** Cambió el estado de una suscripción (la confirmaron, la pausaron, la cancelaron). */
export async function mpHandlePreapproval(id: string) {
  if (!mpConfigured() || !/^[a-z0-9]+$/i.test(id)) return 'ignorado';
  const p = await call<{ id: string; status: string; external_reference: string; payer_email?: string; auto_recurring?: { transaction_amount: number } }>(`/preapproval/${id}`);
  const ref = bizFromRef(p.external_reference);
  if (!ref) return 'sin negocio';
  const prev = subOf(ref.bizId);
  if (prev && prev.id !== p.id && p.status !== 'authorized') return 'suscripción vieja';
  setSub(ref.bizId, { ...(prev ?? { email: p.payer_email ?? '' }), id: p.id, status: p.status, plan: ref.plan, amount: p.auto_recurring?.transaction_amount ?? prev?.amount ?? 0, updated: now() } as Sub);
  return p.status;
}

/** Entró (o rebotó) un débito de la suscripción. Aprobado → cuota del mes pagada y plan activo. */
export async function mpHandleAuthorizedPayment(id: string) {
  if (!mpConfigured() || !/^\d+$/.test(id)) return 'ignorado';
  const a = await call<{ preapproval_id: string; transaction_amount: number; currency_id?: string; payment?: { id: number; status: string }; status?: string; external_reference?: string }>(`/authorized_payments/${id}`);
  const pre = await call<{ external_reference: string }>(`/preapproval/${a.preapproval_id}`);
  const ref = bizFromRef(a.external_reference || pre.external_reference);
  if (!ref) return 'sin negocio';
  const plan = plansNow().find((p) => p.id === ref.plan);
  if (a.payment?.status !== 'approved') {
    const s = subOf(ref.bizId);
    if (s) setSub(ref.bizId, { ...s, updated: now() });
    return a.payment?.status ?? a.status ?? 'sin pago';
  }
  const period = new Date().toISOString().slice(0, 7);
  const label = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  createCharge({ bizId: ref.bizId, kind: 'plan', concept: `Plan ${plan?.name ?? ref.plan} · ${label} (débito automático)`, amount: a.transaction_amount, period, meta: { plan: ref.plan } });
  const c = db().prepare("SELECT id FROM charges WHERE business_id = ? AND kind = 'plan' AND period = ?").get(ref.bizId, period) as { id: number } | undefined;
  if (!c) return 'sin cobro';
  if (approveCharge(c.id, 'mp_debito', String(a.payment.id))) onPaid(c.id);
  const s = subOf(ref.bizId);
  if (s) setSub(ref.bizId, { ...s, last_pay: now(), updated: now() });
  return 'aprobado';
}
