import 'server-only';
import { db } from './db';
import { phoneDigits, type Contact } from './crm';
import { today } from '@/lib/gestion';

// Inquilinos, propietarios y garantes de inmoya Gestión, vistos desde el CRM del super admin.
// Son datos de la cartera de cada inmobiliaria: acá solo se LEEN (nunca se copian ni se editan),
// para dar soporte. No entran en el embudo de ventas de inmoya; en los mails del super admin solo si se los elige a propósito.

export const G_ROLES: [string, string, string][] = [
  ['inquilino', 'Inquilino', 'Inquilinos'],
  ['propietario', 'Propietario', 'Propietarios'],
  ['garante', 'Garante', 'Garantes'],
  ['contacto', 'Otro contacto', 'Otros contactos'],
];
export const gRoleLabel = (r: string) => G_ROLES.find(([k]) => k === r)?.[1] ?? r;

export type GRow = {
  id: number; business_id: number; biz: string; role: string; name: string; doc: string | null; whatsapp: string | null; email: string | null;
  created_at: number; last_at: number;
  /** Contrato vigente como inquilino (unidad) */ unit: string | null;
  /** Cuotas vencidas sin pagar de sus contratos vigentes */ late: number;
  /** Propiedades que tiene a cargo como propietario */ units: number;
  /** Contratos vigentes que garantiza */ guarantees: number;
};

const ROWS_SQL = `
  SELECT p.id, p.business_id, b.name biz, p.role, p.name, p.doc, p.whatsapp, p.email, p.created_at,
    MAX(p.created_at,
        COALESCE((SELECT MAX(r.paid_at) FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id WHERE c.tenant_id = p.id), 0),
        COALESCE((SELECT MAX(m.ts) FROM g_msgs m WHERE m.person_id = p.id), 0)) last_at,
    (SELECT u.name FROM g_contracts c JOIN g_units u ON u.id = c.unit_id WHERE c.tenant_id = p.id AND c.status = 'vigente' ORDER BY c.start DESC LIMIT 1) unit,
    (SELECT COUNT(*) FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id
       WHERE c.tenant_id = p.id AND c.status = 'vigente' AND r.status != 'pagado' AND r.due < ?) late,
    (SELECT COUNT(*) FROM g_units u WHERE u.owner_id = p.id) units,
    (SELECT COUNT(*) FROM g_contracts c WHERE c.status = 'vigente' AND EXISTS (SELECT 1 FROM json_each(c.guarantors) WHERE value = p.id)) guarantees
  FROM g_people p JOIN businesses b ON b.id = p.business_id`;

/** Personas de Gestión de todas las inmobiliarias, con un resumen de su situación. */
export function gestionPeople(f: { q?: string; role?: string; biz?: number } = {}) {
  const q = (f.q ?? '').trim();
  const role = G_ROLES.some(([k]) => k === f.role) ? f.role! : '';
  return db().prepare(
    `${ROWS_SQL} WHERE (? = '' OR p.role = ?) AND (? = 0 OR p.business_id = ?)
       AND (? = '' OR p.name LIKE ? OR p.email LIKE ? OR p.whatsapp LIKE ? OR p.doc LIKE ? OR p.cuit LIKE ? OR b.name LIKE ?)
     ORDER BY last_at DESC LIMIT 500`,
  ).all(today(), role, role, f.biz ?? 0, f.biz ?? 0, q, ...Array(6).fill(`%${q}%`)) as unknown as GRow[];
}

export function gestionCounts() {
  const r = db().prepare(
    `SELECT COUNT(CASE WHEN role = 'inquilino' THEN 1 END) inquilino, COUNT(CASE WHEN role = 'propietario' THEN 1 END) propietario,
            COUNT(CASE WHEN role = 'garante' THEN 1 END) garante, COUNT(DISTINCT business_id) bizs FROM g_people`,
  ).get() as { inquilino: number; propietario: number; garante: number; bizs: number };
  return r;
}

export type GPersonFull = GRow & { cuit: string | null; address: string | null; notes: string | null; gestion_status: string | null };

/** Ficha completa (solo lectura) de una persona de Gestión. */
export function gestionPerson(id: number) {
  const p = db().prepare(`${ROWS_SQL.replace('p.created_at,', 'p.created_at, p.cuit, p.address, p.notes, b.gestion_status,')} WHERE p.id = ?`).get(today(), id) as GPersonFull | undefined;
  if (!p) return null;
  const contracts = db().prepare(
    `SELECT c.id, c.start, c.end, c.rent, c.currency, c.status, c.index_kind, c.index_every, u.name unit, u.address,
       CASE WHEN c.tenant_id = ? THEN 'inquilino' WHEN u.owner_id = ? THEN 'propietario' ELSE 'garante' END how,
       (SELECT name FROM g_people WHERE id = c.tenant_id) tenant,
       (SELECT COUNT(*) FROM g_rents r WHERE r.contract_id = c.id AND r.status = 'pagado') paid,
       (SELECT COUNT(*) FROM g_rents r WHERE r.contract_id = c.id AND r.status != 'pagado' AND r.due < ?) late,
       (SELECT MAX(r.paid_at) FROM g_rents r WHERE r.contract_id = c.id) last_paid
     FROM g_contracts c JOIN g_units u ON u.id = c.unit_id
     WHERE c.business_id = ? AND (c.tenant_id = ? OR u.owner_id = ? OR EXISTS (SELECT 1 FROM json_each(c.guarantors) WHERE value = ?))
     ORDER BY c.status = 'vigente' DESC, c.start DESC`,
  ).all(p.id, p.id, today(), p.business_id, p.id, p.id, p.id) as {
    id: number; start: string; end: string; rent: number; currency: string; status: string; index_kind: string; index_every: number;
    unit: string; address: string | null; how: string; tenant: string | null; paid: number; late: number; last_paid: number | null;
  }[];
  const units = db().prepare('SELECT id, name, tipo, address FROM g_units WHERE owner_id = ? ORDER BY name').all(p.id) as { id: number; name: string; tipo: string; address: string | null }[];
  const msgs = db().prepare('SELECT kind, text, ts FROM g_msgs WHERE person_id = ? ORDER BY ts DESC LIMIT 20').all(p.id) as { kind: string; text: string; ts: number }[];
  return { p, contracts, units, msgs };
}

/** Mismo celular o mail: une a una persona de Gestión con su ficha del CRM (si buscó, consultó o se registró en inmoya). */
const sameAs = (a: { whatsapp: string | null; email: string | null }, b: { whatsapp: string | null; email: string | null }) => {
  const pa = phoneDigits(a.whatsapp), pb = phoneDigits(b.whatsapp);
  return (!!pa && pa === pb) || (!!a.email && !!b.email && a.email.trim().toLowerCase() === b.email.trim().toLowerCase());
};

export function gestionMatchesOf(c: Pick<Contact, 'whatsapp' | 'email'>) {
  if (!c.whatsapp && !c.email) return [];
  const all = db().prepare(
    `SELECT p.id, p.role, p.name, p.whatsapp, p.email, p.created_at, b.name biz FROM g_people p JOIN businesses b ON b.id = p.business_id
     WHERE p.whatsapp IS NOT NULL OR p.email IS NOT NULL`,
  ).all() as { id: number; role: string; name: string; whatsapp: string | null; email: string | null; created_at: number; biz: string }[];
  return all.filter((p) => sameAs(p, c));
}

export function crmMatchOf(p: { whatsapp: string | null; email: string | null }) {
  if (!p.whatsapp && !p.email) return null;
  const pd = phoneDigits(p.whatsapp);
  const all = db().prepare('SELECT * FROM contacts WHERE (email IS NOT NULL AND email = ?) OR whatsapp IS NOT NULL').all(p.email?.trim().toLowerCase() ?? '-') as unknown as Contact[];
  return all.find((c) => (p.email && c.email === p.email.trim().toLowerCase()) || (pd && phoneDigits(c.whatsapp) === pd)) ?? null;
}
