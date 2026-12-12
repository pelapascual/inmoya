import 'server-only';
import { mailApproved } from './notify';
import { db } from './db';
import { approveCharge, payInfo, type Charge } from './billing';

// Mercado Pago (Checkout Pro). Queda apagado hasta que:
//   1) se cargue la variable de entorno MP_ACCESS_TOKEN (credencial de producción de la cuenta de Mercado Pago), y
//   2) se prenda el interruptor en Super admin → Cobros.
// Cuando alguien paga, Mercado Pago avisa a /api/pagos/mp y el cobro se aprueba solo (aviso publicado, plan activo, etc.).

const API = 'https://api.mercadopago.com';
const site = () => (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');

export const mpConfigured = () => !!process.env.MP_ACCESS_TOKEN;
export const mpEnabled = () => mpConfigured() && payInfo().mp_on;

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API + path, {
    ...init,
    headers: { authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}`, 'content-type': 'application/json', ...(init?.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Mercado Pago respondió ${r.status}`);
  return (await r.json()) as T;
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
      back_urls: { success: `${site()}/panel/pagos?ok=mp`, pending: `${site()}/panel/pagos?ok=mp-pend`, failure: `${site()}/panel/pagos?ok=mp-error` },
      auto_return: 'approved',
      statement_descriptor: 'INMOYA',
    }),
  });
  return pref.init_point;
}

/** Aviso de Mercado Pago: consultamos el pago con nuestra credencial (no confiamos en lo que llega) y aprobamos. */
export async function mpHandlePayment(paymentId: string) {
  if (!mpConfigured() || !/^\d+$/.test(paymentId)) return 'ignorado';
  const p = await call<{ status: string; external_reference: string; transaction_amount: number; currency_id: string }>(`/v1/payments/${paymentId}`);
  const id = Number(p.external_reference);
  const c = db().prepare('SELECT * FROM charges WHERE id = ?').get(id) as Charge | undefined;
  if (!c) return 'sin cobro';
  if (p.status !== 'approved') return p.status;
  if (p.currency_id !== 'ARS' || p.transaction_amount + 0.5 < c.amount) return 'monto distinto';
  if (approveCharge(id, 'mercadopago', paymentId)) mailApproved(id);
  return 'aprobado';
}
