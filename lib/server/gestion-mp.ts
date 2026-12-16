// Cobro del alquiler con Mercado Pago: la plata va directo a la cuenta de Mercado Pago de la inmobiliaria
// (con su propia credencial, que carga en Gestión → Mi cuenta). inmoya no toca el dinero.
import { db, now } from './db';
import { assignReceipt } from './gestion-docs';
import { logMsg } from './gestion';
import { gconf, portalPath } from './portal';
import { fmtPeriod } from '@/lib/gestion';

const API = 'https://api.mercadopago.com';
const site = () => (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');

async function call<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(API + path, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init?.headers || {}) },
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error(`Mercado Pago respondió ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`);
  return (await r.json()) as T;
}

export const mpReady = (bizId: number) => { const c = gconf({ id: bizId }); return !!(c.mp_on && c.mp_token); };

/** Prueba la credencial de la inmobiliaria. */
export async function gmpWhoAmI(token: string) {
  const u = await call<{ id: number; nickname?: string; site_id?: string }>(token, '/users/me');
  return `${u.nickname ?? u.id}${u.site_id ? ` (${u.site_id})` : ''}`;
}

/** Link de pago de una cuota, para el inquilino. */
export async function rentCheckoutUrl(bizId: number, token: string, rentId: number) {
  const conf = gconf({ id: bizId });
  if (!conf.mp_on || !conf.mp_token) throw new Error('sin mp');
  const r = db().prepare(
    `SELECT r.id, r.period, r.amount, r.paid, c.currency, u.name unit FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id
     WHERE r.id = ? AND r.business_id = ? AND r.status != 'pagado'`,
  ).get(rentId, bizId) as { id: number; period: string; amount: number; paid: number; currency: string; unit: string } | undefined;
  if (!r || r.currency !== 'ARS') throw new Error('cuota');
  const due = Math.round(r.amount - r.paid);
  const back = site() + portalPath(token);
  const pref = await call<{ init_point: string }>(conf.mp_token, '/checkout/preferences', {
    method: 'POST',
    headers: { 'x-idempotency-key': `iyg-${r.id}-${due}` },
    body: JSON.stringify({
      items: [{ id: `g${r.id}`, title: `Alquiler ${fmtPeriod(r.period).toLowerCase()} · ${r.unit}`.slice(0, 120), quantity: 1, unit_price: due, currency_id: 'ARS' }],
      external_reference: `g:${r.id}`,
      notification_url: `${site()}/api/gestion/mp?b=${bizId}`,
      back_urls: { success: `${back}?ok=mp#cuotas`, pending: `${back}?ok=mp-pend#cuotas`, failure: `${back}?ok=mp-error#cuotas` },
      auto_return: 'approved',
    }),
  });
  return pref.init_point;
}

/** Aviso de Mercado Pago: consultamos el pago con la credencial de esa inmobiliaria y, si está aprobado, la cuota queda cobrada. */
export async function handleRentPayment(bizId: number, paymentId: string) {
  const conf = gconf({ id: bizId });
  if (!conf.mp_token || !/^\d+$/.test(paymentId)) return 'ignorado';
  const p = await call<{ status: string; external_reference: string | null; transaction_amount: number }>(conf.mp_token, `/v1/payments/${paymentId}`);
  const m = p.external_reference?.match(/^g:(\d+)$/);
  if (!m) return 'sin referencia';
  if (p.status !== 'approved') return p.status;
  const r = db().prepare('SELECT id, contract_id, amount, paid, status, period, mp_payment FROM g_rents WHERE id = ? AND business_id = ?').get(Number(m[1]), bizId) as { id: number; contract_id: number; amount: number; paid: number; status: string; period: string; mp_payment: string | null } | undefined;
  if (!r) return 'sin cuota';
  if (r.mp_payment?.split(',').includes(paymentId)) return 'repetido';
  const paid = r.paid + p.transaction_amount;
  db().prepare("UPDATE g_rents SET status = ?, paid = ?, paid_at = ?, method = 'Mercado Pago', mp_payment = ? WHERE id = ?")
    .run(paid >= r.amount ? 'pagado' : 'parcial', paid, now(), [r.mp_payment, paymentId].filter(Boolean).join(','), r.id);
  assignReceipt(bizId, r.id);
  const c = db().prepare('SELECT tenant_id FROM g_contracts WHERE id = ?').get(r.contract_id) as { tenant_id: number | null };
  logMsg(bizId, { person: c.tenant_id, contract: r.contract_id, kind: 'pago-mp', text: `Entró por Mercado Pago el alquiler de ${fmtPeriod(r.period).toLowerCase()}: $ ${Math.round(p.transaction_amount).toLocaleString('es-AR')}.` });
  return 'cobrado';
}
