// Link privado del inquilino (inmoya Gestión · <inmobiliaria>): completa sus datos y los del garante,
// ve sus cuotas y recibos, y paga. Se entra solo con el link: no hace falta cuenta.
import crypto from 'node:crypto';
import { db, now } from './db';
import type { Business } from './auth';
import type { GContract, GPerson, GUnit } from './gestion';
import { SITE_URL } from '@/lib/seo';
import { parseJSON } from './listings';

export type GPortal = { token: string; business_id: number; contract_id: number; person_id: number | null; created_at: number; filled_at: number | null; seen_at: number | null; own_guarantors: string };
export type GConf = { alias?: string; cbu?: string; titular?: string; banco?: string; mp_token?: string; mp_on?: boolean; rep_auto?: boolean; rep_day?: number; rep_last?: string };

export const gconf = (biz: Pick<Business, 'id'>) =>
  parseJSON<GConf>((db().prepare('SELECT gestion_conf FROM businesses WHERE id = ?').get(biz.id) as { gestion_conf: string } | undefined)?.gestion_conf ?? '{}', {});

export const portalPath = (token: string) => `/gestion/inquilino/${token}`;
export const portalUrl = (token: string) => SITE_URL + portalPath(token);

/** El link del inquilino de un contrato (lo crea la primera vez). */
export function portalFor(bizId: number, contractId: number) {
  const ex = db().prepare('SELECT * FROM g_portal WHERE contract_id = ? AND business_id = ?').get(contractId, bizId) as GPortal | undefined;
  const c = db().prepare('SELECT tenant_id FROM g_contracts WHERE id = ? AND business_id = ?').get(contractId, bizId) as { tenant_id: number | null } | undefined;
  if (!c) return null;
  if (ex) {
    if (ex.person_id !== c.tenant_id) db().prepare('UPDATE g_portal SET person_id = ? WHERE token = ?').run(c.tenant_id, ex.token);
    return { ...ex, person_id: c.tenant_id };
  }
  const token = crypto.randomBytes(18).toString('base64url');
  db().prepare('INSERT INTO g_portal (token, business_id, contract_id, person_id, created_at) VALUES (?,?,?,?,?)').run(token, bizId, contractId, c.tenant_id, now());
  return db().prepare('SELECT * FROM g_portal WHERE token = ?').get(token) as GPortal;
}

export const portalOf = (bizId: number, contractId: number) =>
  db().prepare('SELECT * FROM g_portal WHERE contract_id = ? AND business_id = ?').get(contractId, bizId) as GPortal | undefined;

/** Todo lo que necesita la página del inquilino, a partir del token. */
export function loadPortal(token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const p = db().prepare('SELECT * FROM g_portal WHERE token = ?').get(token) as GPortal | undefined;
  if (!p) return null;
  const biz = db().prepare('SELECT id, name, logo, whatsapp, email, cuit, region, gestion_status FROM businesses WHERE id = ?').get(p.business_id) as Pick<Business, 'id' | 'name' | 'logo' | 'whatsapp' | 'email' | 'cuit' | 'region'> & { gestion_status: string | null } | undefined;
  const c = db().prepare('SELECT * FROM g_contracts WHERE id = ?').get(p.contract_id) as GContract | undefined;
  if (!biz || !c) return null;
  const unit = db().prepare('SELECT * FROM g_units WHERE id = ?').get(c.unit_id) as GUnit;
  const tenant = c.tenant_id ? (db().prepare('SELECT * FROM g_people WHERE id = ?').get(c.tenant_id) as GPerson | undefined) : undefined;
  const own: number[] = JSON.parse(p.own_guarantors || '[]');
  const guarantors = own.map((id) => db().prepare('SELECT * FROM g_people WHERE id = ? AND business_id = ?').get(id, biz.id) as GPerson | undefined).filter(Boolean) as GPerson[];
  return { p, biz, c, unit, tenant, guarantors };
}

export const touchPortal = (token: string) => db().prepare('UPDATE g_portal SET seen_at = ? WHERE token = ?').run(now(), token);

/** Mensaje de WhatsApp con el link para el inquilino. */
export function inviteText(o: { tenant?: string | null; biz: string; unit: string; token: string; filled?: boolean }) {
  const hi = o.tenant ? `¡Hola ${o.tenant.split(' ')[0]}!` : '¡Hola!';
  return o.filled
    ? `${hi} Te dejo el link de tu alquiler de ${o.unit}, para ver tus cuotas, recibos y pagar: ${portalUrl(o.token)}\n${o.biz}`
    : `${hi} Soy de ${o.biz}. Para armar el contrato de ${o.unit}, completá tus datos (y los de tu garante, si tenés) en este link: ${portalUrl(o.token)}\nDespués te queda para ver tus cuotas, recibos y pagar.`;
}
