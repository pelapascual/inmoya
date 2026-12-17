// Reporte del mes de ingresos y egresos, para el propietario o el inquilino: un link privado que se imprime o se guarda en PDF.
import crypto from 'node:crypto';
import { db, now } from './db';
import type { Business } from './auth';
import type { GPerson } from './gestion';
import { settlementsFor } from './gestion-docs';
import { BILLS, billPart, catLabel, fmtPeriod, money } from '@/lib/gestion';
import { SITE_URL } from '@/lib/seo';

export type ReportKind = 'propietario' | 'inquilino';
export type RLine = { label: string; detail?: string; amount: number; sign: 1 | -1; state?: string };
export type Report = {
  token: string; kind: ReportKind; period: string; person: GPerson;
  biz: Pick<Business, 'id' | 'name' | 'logo' | 'cuit' | 'whatsapp' | 'email'>;
  income: RLine[]; expense: RLine[]; pending: RLine[]; totalIn: number; totalOut: number; currency: string;
};

export const reportPath = (token: string) => `/gestion/reporte/${token}`;
export const reportUrl = (token: string) => SITE_URL + reportPath(token);

/** El link del reporte (lo crea la primera vez). */
export function reportToken(bizId: number, kind: ReportKind, personId: number, period: string) {
  const ex = db().prepare('SELECT token FROM g_reports WHERE business_id = ? AND kind = ? AND person_id = ? AND period = ?').get(bizId, kind, personId, period) as { token: string } | undefined;
  if (ex) return ex.token;
  const token = crypto.randomBytes(18).toString('base64url');
  db().prepare('INSERT INTO g_reports (token, business_id, kind, person_id, period, created_at) VALUES (?,?,?,?,?,?)').run(token, bizId, kind, personId, period, now());
  return token;
}

const billName = (k: string) => BILLS.find((x) => x.id === k)?.label ?? k;

/** Arma el reporte con los datos de hoy (si después se carga algo del mes, el link lo muestra actualizado). */
export function loadReport(token: string): Report | null {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  const r = db().prepare('SELECT * FROM g_reports WHERE token = ?').get(token) as { business_id: number; kind: ReportKind; person_id: number; period: string } | undefined;
  if (!r) return null;
  const biz = db().prepare('SELECT id, name, logo, cuit, whatsapp, email FROM businesses WHERE id = ?').get(r.business_id) as Report['biz'] | undefined;
  const person = db().prepare('SELECT * FROM g_people WHERE id = ? AND business_id = ?').get(r.person_id, r.business_id) as GPerson | undefined;
  if (!biz || !person) return null;
  const base = { token, kind: r.kind, period: r.period, person, biz };
  if (r.kind === 'propietario') {
    const s = settlementsFor(biz.id, r.period, person.id)[0];
    const income = (s?.lines ?? []).filter((l) => l.kind === 'alquiler').map((l) => ({ label: l.label, amount: l.amount, sign: 1 as const }));
    const expense: RLine[] = [
      ...(s?.commission ? [{ label: 'Comisión por administración', amount: s.commission, sign: -1 as const }] : []),
      ...(s?.lines ?? []).filter((l) => l.kind === 'gasto').map((l) => ({ label: l.label, amount: l.amount, sign: -1 as const })),
    ];
    // Lo que falta cobrar del mes, para que el dueño lo sepa.
    const pending = (db().prepare(
      `SELECT r.amount - r.paid due, u.name unit, t.name tenant FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id
       LEFT JOIN g_people t ON t.id = c.tenant_id WHERE r.business_id = ? AND u.owner_id = ? AND r.period = ? AND r.status != 'pagado'`,
    ).all(biz.id, person.id, r.period) as { due: number; unit: string; tenant: string | null }[]).map((x) => ({ label: `Alquiler ${x.unit}${x.tenant ? ` (${x.tenant})` : ''}`, amount: x.due, sign: 1 as const, state: 'Sin cobrar' }));
    return { ...base, income, expense, pending, totalIn: s?.income ?? 0, totalOut: (s?.commission ?? 0) + (s?.expenses ?? 0), currency: s?.currency ?? 'ARS' };
  }
  // Inquilino: lo que pagó en el mes (alquiler e impuestos o servicios a su cargo) y lo que le queda pendiente; y lo que pidió que le reintegren.
  const rents = db().prepare(
    `SELECT r.amount, r.paid, r.status, r.receipt_no, c.currency, u.name unit FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id
     WHERE r.business_id = ? AND c.tenant_id = ? AND r.period = ?`,
  ).all(biz.id, person.id, r.period) as { amount: number; paid: number; status: string; receipt_no: number | null; currency: string; unit: string }[];
  const bills = db().prepare(
    `SELECT b.kind, b.category, b.amount, b.status, b.payer, b.share, b.approval, b.source, u.name unit FROM g_bills b JOIN g_units u ON u.id = b.unit_id
     WHERE b.business_id = ? AND b.approval != 'rechazado' AND (b.period = ? OR (b.period IS NULL AND strftime('%Y-%m', b.created_at / 1000, 'unixepoch') = ?))
       AND (b.contract_id IN (SELECT id FROM g_contracts WHERE tenant_id = ?) OR ((b.payer = 'inquilino' OR (b.payer = 'propietario' AND b.share < 100)) AND b.unit_id IN (SELECT unit_id FROM g_contracts WHERE tenant_id = ? AND status = 'vigente')))`,
  ).all(biz.id, r.period, r.period, person.id, person.id) as { kind: string; category: string; amount: number; status: string; payer: string; share: number; approval: string; source: string; unit: string }[];
  // Del inquilino va solo su parte (en los gastos repartidos con el dueño, su %).
  const mine = (b: (typeof bills)[number]) => billPart(b, 'inquilino');
  const pctTxt = (b: (typeof bills)[number]) => (b.amount && mine(b) < b.amount ? ` · tu parte de ${money(b.amount)}` : '');
  const expense: RLine[] = [
    ...rents.filter((x) => x.paid > 0).map((x) => ({ label: `Alquiler ${fmtPeriod(r.period).toLowerCase()} · ${x.unit}`, detail: x.receipt_no ? `Recibo N.º ${String(x.receipt_no).padStart(6, '0')}` : undefined, amount: x.paid, sign: -1 as const })),
    ...bills.filter((b) => b.status === 'pagado' && mine(b) > 0 && !(b.source === 'inquilino' && b.payer === 'propietario')).map((b) => ({ label: `${billName(b.kind)} · ${b.unit}`, detail: catLabel(b.category) + pctTxt(b), amount: mine(b), sign: -1 as const, state: b.approval === 'pendiente' ? 'En revisión' : undefined })),
  ];
  const income: RLine[] = bills.filter((b) => b.source === 'inquilino' && b.payer === 'propietario' && b.status === 'pagado').map((b) => ({ label: `Reintegro: ${billName(b.kind)} · ${b.unit}`, detail: catLabel(b.category), amount: billPart(b, 'propietario'), sign: 1 as const, state: b.approval === 'pendiente' ? 'En revisión' : 'Aprobado' }));
  const pending: RLine[] = [
    ...rents.filter((x) => x.status !== 'pagado').map((x) => ({ label: `Alquiler · ${x.unit}`, amount: x.amount - x.paid, sign: -1 as const, state: 'Pendiente' })),
    ...bills.filter((b) => b.status !== 'pagado' && mine(b) > 0 && b.approval === 'aprobado').map((b) => ({ label: `${billName(b.kind)} · ${b.unit}`, detail: catLabel(b.category) + pctTxt(b), amount: mine(b), sign: -1 as const, state: 'Pendiente' })),
  ];
  const sum = (l: RLine[]) => l.reduce((a, x) => a + x.amount, 0);
  return { ...base, income, expense, pending, totalIn: sum(income), totalOut: sum(expense), currency: rents[0]?.currency ?? 'ARS' };
}

export const touchReport = (token: string) => db().prepare('UPDATE g_reports SET seen_at = ? WHERE token = ?').run(now(), token);

/** Quiénes reciben reporte en un mes: propietarios con propiedades y inquilinos con contrato vigente en ese mes. */
export function reportPeople(bizId: number, period: string) {
  const owners = db().prepare('SELECT DISTINCT p.* FROM g_people p JOIN g_units u ON u.owner_id = p.id WHERE p.business_id = ? ORDER BY p.name COLLATE NOCASE').all(bizId) as unknown as GPerson[];
  const tenants = db().prepare(
    `SELECT DISTINCT p.* FROM g_people p JOIN g_contracts c ON c.tenant_id = p.id WHERE p.business_id = ? AND c.status IN ('vigente','finalizado','rescindido')
     AND substr(c.start, 1, 7) <= ? AND substr(c.end, 1, 7) >= ? ORDER BY p.name COLLATE NOCASE`,
  ).all(bizId, period, period) as unknown as GPerson[];
  return { owners, tenants };
}

export const reportSent = (token: string) => db().prepare('UPDATE g_reports SET sent_at = ? WHERE token = ?').run(now(), token);
