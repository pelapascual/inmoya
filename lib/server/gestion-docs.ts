// Documentos de inmoya Gestión: contratos desde plantillas, recibos numerados y liquidaciones a propietarios.
import { db } from './db';
import type { Business } from './auth';
import type { GContract, GPerson, GUnit } from './gestion';
import { BUILTIN, enLetras } from '@/lib/gestion-templates';
import { BILLS, billPart, daysBetween, money, everyLabel, indexLabel, unitTipoLabel } from '@/lib/gestion';

export type GTemplate = { id: string; name: string; body: string; own: boolean; updated_at?: number };

/** Modelos de base más las plantillas propias del negocio. Las propias tienen id numérico; las de base, "b-<id>". */
export function templatesOf(bizId: number): GTemplate[] {
  const own = db().prepare('SELECT id, name, body, updated_at FROM g_templates WHERE business_id = ? ORDER BY name COLLATE NOCASE').all(bizId) as { id: number; name: string; body: string; updated_at: number }[];
  return [...own.map((t) => ({ ...t, id: String(t.id), own: true })), ...BUILTIN.map((t) => ({ ...t, id: `b-${t.id}`, own: false }))];
}
export const templateOf = (bizId: number, id: string) => templatesOf(bizId).find((t) => t.id === id);

const person = (id: number | null | undefined) => (id ? (db().prepare('SELECT * FROM g_people WHERE id = ?').get(id) as GPerson | undefined) : undefined);
const docOf = (p?: GPerson) => (p ? [p.doc && `DNI ${p.doc}`, p.cuit && `CUIT ${p.cuit}`].filter(Boolean).join(', ') : '');
export const cityOf = (biz: Pick<Business, 'region'>) => (db().prepare("SELECT name FROM regions WHERE slug = ? AND level = 'region'").get(biz.region) as { name: string } | undefined)?.name.replace(/^Gran /, '') ?? '';

/** Los datos del contrato para rellenar las {{variables}} de una plantilla. */
export function contractVars(biz: Pick<Business, 'name' | 'region'>, c: GContract): Record<string, string> {
  const unit = db().prepare('SELECT * FROM g_units WHERE id = ?').get(c.unit_id) as GUnit;
  const owner = person(unit.owner_id), tenant = person(c.tenant_id);
  const gs = (JSON.parse(c.guarantors || '[]') as number[]).map(person).filter(Boolean) as GPerson[];
  const cur = c.currency === 'USD' ? 'dólares estadounidenses' : 'pesos';
  const sym = c.currency === 'USD' ? 'US$' : '$';
  const months = Math.max(1, Math.round(daysBetween(c.start, c.end) / 30.44));
  return {
    fecha_hoy: fmtLong(new Date().toISOString().slice(0, 10)),
    ciudad: cityOf(biz),
    inmobiliaria: biz.name,
    propietario: owner?.name ?? '',
    propietario_dni: docOf(owner),
    propietario_domicilio: owner?.address ?? '',
    inquilino: tenant?.name ?? '',
    inquilino_dni: docOf(tenant),
    inquilino_domicilio: tenant?.address ?? '',
    garantes: gs.map((g) => [g.name, docOf(g), g.address && `con domicilio en ${g.address}`].filter(Boolean).join(', ')).join('; '),
    propiedad: unit.name,
    direccion: unit.address ?? unit.name,
    tipo: unitTipoLabel(unit.tipo).toLowerCase(),
    inicio: fmtLong(c.start),
    fin: fmtLong(c.end),
    plazo_meses: `${months} (${enLetras(months)})`,
    alquiler: `${sym} ${Math.round(c.rent).toLocaleString('es-AR')}`,
    alquiler_letras: `${enLetras(c.rent)} ${cur}`,
    moneda: cur,
    dia_pago: String(c.pay_day),
    deposito: c.deposit ? `${sym} ${Math.round(c.deposit).toLocaleString('es-AR')}` : '',
    deposito_letras: c.deposit ? `${enLetras(c.deposit)} ${cur}` : '',
    indice: c.index_kind === 'fijo' ? `un porcentaje fijo del ${c.index_pct}%` : c.index_kind === 'sin' ? 'sin ajuste' : indexLabel(c.index_kind),
    frecuencia: everyLabel(c.index_every).toLowerCase(),
    porcentaje: c.index_kind === 'fijo' ? `${c.index_pct}%` : '',
  };
}

/** "2026-03-01" → "1 de marzo de 2026" */
export const fmtLong = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ——— Recibos ———
/** Le da número de recibo a una cuota cobrada (correlativo por negocio). Si ya tenía, lo deja. */
export function assignReceipt(bizId: number, rentId: number) {
  db().prepare(
    `UPDATE g_rents SET receipt_no = (SELECT COALESCE(MAX(receipt_no), 0) + 1 FROM g_rents WHERE business_id = ?)
     WHERE id = ? AND business_id = ? AND receipt_no IS NULL`,
  ).run(bizId, rentId, bizId);
}

// ——— Liquidaciones a propietarios ———
export type SettleLine = { kind: 'alquiler' | 'gasto'; label: string; amount: number; commission?: number; currency: string };
export type Settlement = { owner: GPerson; period: string; income: number; commission: number; expenses: number; total: number; lines: SettleLine[]; currency: string; saved?: { status: string; paid_at: number | null } };

/** Arma la liquidación de un mes: lo cobrado de sus propiedades, menos la comisión, menos los gastos que paga el dueño. */
export function settlementsFor(bizId: number, period: string, ownerId?: number): Settlement[] {
  const owners = db().prepare(
    `SELECT DISTINCT p.* FROM g_people p JOIN g_units u ON u.owner_id = p.id WHERE p.business_id = ? ${ownerId ? 'AND p.id = ?' : ''} ORDER BY p.name COLLATE NOCASE`,
  ).all(...(ownerId ? [bizId, ownerId] : [bizId])) as unknown as GPerson[];
  return owners.map((owner) => {
    const rents = db().prepare(
      `SELECT r.paid, r.status, c.commission, c.currency, u.name unit, t.name tenant FROM g_rents r
       JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people t ON t.id = c.tenant_id
       WHERE r.business_id = ? AND u.owner_id = ? AND r.period = ? AND r.status IN ('pagado','parcial') ORDER BY u.name`,
    ).all(bizId, owner.id, period) as { paid: number; status: string; commission: number; currency: string; unit: string; tenant: string | null }[];
    const bills = db().prepare(
      // Lo que le toca al dueño: los gastos a su cargo y su parte de los que están repartidos con el inquilino.
      `SELECT b.kind, b.amount, b.payer, b.share, b.note, u.name unit FROM g_bills b JOIN g_units u ON u.id = b.unit_id
       WHERE b.business_id = ? AND u.owner_id = ? AND (b.payer = 'propietario' OR (b.payer = 'inquilino' AND b.share < 100)) AND b.status = 'pagado' AND b.approval = 'aprobado' AND b.period = ? ORDER BY u.name`,
    ).all(bizId, owner.id, period) as { kind: string; amount: number; payer: string; share: number; note: string | null; unit: string }[];
    const lines: SettleLine[] = [
      ...rents.map((r) => ({ kind: 'alquiler' as const, label: `Alquiler ${r.unit}${r.tenant ? ` (${r.tenant})` : ''}${r.status === 'parcial' ? ' · pago parcial' : ''}`, amount: r.paid, commission: Math.round((r.paid * r.commission) / 100), currency: r.currency })),
      ...bills.map((b) => {
        const part = billPart(b, 'propietario');
        const pct = b.amount ? Math.round((part / b.amount) * 100) : 100;
        return { kind: 'gasto' as const, label: `${BILLS.find((x) => x.id === b.kind)?.label ?? b.kind} · ${b.unit}${pct < 100 ? ` (le toca el ${pct}% de ${money(b.amount)})` : ''}${b.note ? ` (${b.note})` : ''}`, amount: part, currency: 'ARS' };
      }),
    ];
    const income = lines.filter((l) => l.kind === 'alquiler').reduce((s, l) => s + l.amount, 0);
    const commission = lines.reduce((s, l) => s + (l.commission ?? 0), 0);
    const expenses = lines.filter((l) => l.kind === 'gasto').reduce((s, l) => s + l.amount, 0);
    const saved = db().prepare('SELECT status, paid_at FROM g_settlements WHERE business_id = ? AND owner_id = ? AND period = ?').get(bizId, owner.id, period) as { status: string; paid_at: number | null } | undefined;
    const currency = rents.length && rents.every((r) => r.currency === 'USD') ? 'USD' : 'ARS';
    return { owner, period, income, commission, expenses, total: income - commission - expenses, lines, currency, saved };
  });
}

