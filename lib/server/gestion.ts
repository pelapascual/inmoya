import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { redirect } from 'next/navigation';
import { DATA_DIR, db, now } from './db';
import { requireBusiness, type Business } from './auth';
import { prices } from './billing';
import { addDays, periods, thisPeriod, today } from '@/lib/gestion';

// inmoya Gestión: administración de alquileres. Es un módulo aparte del panel (/gestion), con su propio abono mensual.

export type GPerson = { id: number; business_id: number; role: string; name: string; doc: string | null; cuit: string | null; whatsapp: string | null; email: string | null; address: string | null; notes: string | null; created_at: number };
export type GUnit = { id: number; business_id: number; owner_id: number | null; listing_id: number | null; name: string; tipo: string; modalidad: string; address: string | null; zona: string | null; notes: string | null; created_at: number };
export type GContract = {
  id: number; business_id: number; unit_id: number; tenant_id: number | null; guarantors: string; start: string; end: string; rent: number; currency: string;
  deposit: number; pay_day: number; index_kind: string; index_every: number; index_pct: number; last_adjust: string | null; commission: number;
  status: string; file: string | null; notes: string | null; created_at: number; since?: string | null;
};
export type GRent = { id: number; contract_id: number; business_id: number; period: string; amount: number; due: string; status: string; paid: number; paid_at: number | null; method: string | null; note: string | null; receipt_no?: number | null };
export type GBill = { id: number; business_id: number; unit_id: number; kind: string; period: string | null; amount: number; due: string | null; payer: string; share?: number; status: string; paid_at: number | null; receipt: string | null; note: string | null; created_at: number };
export type GMsg = { id: number; business_id: number; person_id: number | null; contract_id: number | null; kind: string; text: string; ts: number };

const DAY = 864e5;
const GRACE_DAYS = 10;

/** En qué estado está el módulo para un negocio. */
export function gestionState(biz: Pick<Business, 'id'>) {
  const r = db().prepare('SELECT gestion_status, gestion_until FROM businesses WHERE id = ?').get(biz.id) as { gestion_status: string | null; gestion_until: number | null };
  const until = r.gestion_until ?? 0;
  const status = r.gestion_status;
  const grace = status === 'activa' ? GRACE_DAYS * DAY : 0;
  // Cortesía sin fecha (la da el super admin): no vence nunca.
  const forever = status === 'cortesia' && !r.gestion_until;
  const active = !!status && (forever || until + grace > now());
  return { status, until, active, forever, trial: status === 'prueba', daysLeft: forever ? Infinity : Math.max(0, Math.ceil((until - now()) / DAY)) };
}

/** Para cada página de /gestion: hace falta cuenta de negocio y el módulo activo (o ser super admin). */
export async function requireGestion() {
  const r = await requireBusiness('/gestion/alta');
  const st = gestionState(r.biz);
  if (!st.active && r.user.role !== 'admin') redirect('/gestion/activar');
  return { ...r, st };
}

export function startTrial(bizId: number) {
  const days = prices().gestion_trial || 30;
  return db().prepare("UPDATE businesses SET gestion_status = 'prueba', gestion_until = ? WHERE id = ? AND gestion_status IS NULL").run(now() + days * DAY, bizId).changes > 0;
}

// ——— Cuotas del alquiler ———

/**
 * Crea las cuotas que faltan de cada contrato vigente, hasta el mes que viene. Arrancan desde que la administramos
 * ("since", para las administraciones que venían de antes) o, si no se puso, desde el mes en que se cargó el contrato
 * (así, si lo cargás a mitad de camino, no aparecen meses viejos como deuda).
 */
export function ensureRents(bizId: number) {
  const cs = db().prepare("SELECT id, start, end, rent, pay_day, created_at, since FROM g_contracts WHERE business_id = ? AND status = 'vigente'").all(bizId) as Pick<GContract, 'id' | 'start' | 'end' | 'rent' | 'pay_day' | 'created_at' | 'since'>[];
  const upto = addDays(thisPeriod() + '-01', 40).slice(0, 7);
  const ins = db().prepare('INSERT OR IGNORE INTO g_rents (contract_id, business_id, period, amount, due) VALUES (?,?,?,?,?)');
  for (const c of cs) {
    const from = rentsFrom(c);
    for (const p of periods(c.start, c.end, c.pay_day)) if (p.period >= from && p.period <= upto) ins.run(c.id, bizId, p.period, c.rent, p.due);
  }
}

/** Primer mes (AAAA-MM) con cuota: desde que la administramos o desde que se cargó el contrato. */
export const rentsFrom = (c: Pick<GContract, 'created_at' | 'since'>) =>
  c.since ? c.since.slice(0, 7) : new Date(c.created_at).toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).slice(0, 7);

/**
 * Marca como cobradas las cuotas de un contrato anteriores a un mes (por defecto, el actual): sirve para las
 * administraciones que venían de antes, donde esos meses ya se cobraron por fuera. Quedan cobradas en su vencimiento,
 * sin número de recibo (no se emitieron desde inmoya). Devuelve cuántas marcó.
 */
export const PAST_NOTE = 'Cobrada antes de pasarla a inmoya Gestión';
export function markPastRentsPaid(bizId: number, contractId: number, before = thisPeriod()) {
  return db().prepare(
    `UPDATE g_rents SET status = 'pagado', paid = amount, method = NULL, note = COALESCE(note, ?),
       paid_at = CAST(strftime('%s', due || ' 12:00:00') AS INTEGER) * 1000 + 3 * 3600000
     WHERE business_id = ? AND contract_id = ? AND period < ? AND status != 'pagado'`,
  ).run(PAST_NOTE, bizId, contractId, before).changes;
}

export const rentState = (r: Pick<GRent, 'status' | 'due'>) => (r.status === 'pagado' ? 'pagado' : r.due < today() ? 'vencido' : 'pendiente');
export const billState = (b: Pick<GBill, 'status' | 'due'>) => (b.status === 'pagado' ? 'pagado' : b.due && b.due < today() ? 'vencido' : 'pendiente');

// ——— Archivos privados (contratos y comprobantes): nunca se sirven por /media ———
const DIR = path.join(DATA_DIR, 'privado', 'gestion');

export async function saveGFile(bizId: number, prefix: string, file: File) {
  if (!file.size) return null;
  if (file.size > 25e6) throw new Error('grande');
  const buf = Buffer.from(await file.arrayBuffer());
  const dir = path.join(DIR, String(bizId));
  fs.mkdirSync(dir, { recursive: true });
  const stamp = `${prefix}-${Date.now()}`;
  if (buf.subarray(0, 5).toString() === '%PDF-') {
    if (buf.length > 8e6) throw new Error('pdf grande');
    fs.writeFileSync(path.join(dir, stamp + '.pdf'), buf);
    return `${bizId}/${stamp}.pdf`;
  }
  // Fotos de comprobantes livianas: se achican a lo que hace falta para leerlas (unos 150 a 300 KB).
  await sharp(buf, { failOn: 'error', limitInputPixels: 60e6 }).rotate().resize({ width: 1600, height: 2200, fit: 'inside', withoutEnlargement: true }).webp({ quality: 68, effort: 5 }).toFile(path.join(dir, stamp + '.webp'));
  return `${bizId}/${stamp}.webp`;
}

export function readGFile(rel: string, bizId: number) {
  const m = /^(\d+)\/[a-z]+-\d+-\d+\.(webp|pdf)$/.exec(rel);
  if (!m || Number(m[1]) !== bizId) return null;
  const p = path.join(DIR, rel);
  return fs.existsSync(p) ? { buf: fs.readFileSync(p), type: rel.endsWith('.pdf') ? 'application/pdf' : 'image/webp' } : null;
}

export const fileUrl = (rel: string | null) => (rel ? `/api/gestion/archivo?f=${encodeURIComponent(rel)}` : null);

// ——— Consultas comunes ———
export const peopleOf = (bizId: number, role?: string) =>
  (role
    ? db().prepare('SELECT * FROM g_people WHERE business_id = ? AND role = ? ORDER BY name COLLATE NOCASE').all(bizId, role)
    : db().prepare('SELECT * FROM g_people WHERE business_id = ? ORDER BY name COLLATE NOCASE').all(bizId)) as unknown as GPerson[];
export const unitsOf = (bizId: number) => db().prepare('SELECT * FROM g_units WHERE business_id = ? ORDER BY name COLLATE NOCASE').all(bizId) as unknown as GUnit[];

export type ContractRow = GContract & { unit_name: string; unit_tipo: string; tenant_name: string | null; tenant_wa: string | null };
export const contractsOf = (bizId: number, where = '1=1', ...args: (string | number)[]) =>
  db().prepare(
    `SELECT c.*, u.name unit_name, u.tipo unit_tipo, p.name tenant_name, p.whatsapp tenant_wa FROM g_contracts c
     JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE c.business_id = ? AND ${where} ORDER BY c.end`,
  ).all(bizId, ...args) as unknown as ContractRow[];

export function logMsg(bizId: number, m: { person?: number | null; contract?: number | null; kind: string; text: string }) {
  db().prepare('INSERT INTO g_msgs (business_id, person_id, contract_id, kind, text, ts) VALUES (?,?,?,?,?,?)').run(bizId, m.person ?? null, m.contract ?? null, m.kind, m.text.slice(0, 2000), now());
}

/** Quién está vinculado a qué: dueño principal, inquilino y garantes del contrato vigente, y vínculos a mano. */
export type GLink = { key: string; link_id: number | null; unit_id: number; unit: string; person_id: number; name: string; whatsapp: string | null; role: string; how: 'dueño' | 'contrato' | 'vinculo'; note: string | null; contract_id: number | null };

export function linksOf(bizId: number, by: { unit?: number; person?: number }): GLink[] {
  const w = by.unit ? 'u.id = ?' : 'p.id = ?';
  const arg = by.unit ?? by.person ?? 0;
  const rows = db().prepare(
    `SELECT * FROM (
       SELECT 'o' || u.id key, NULL link_id, u.id unit_id, u.name unit, p.id person_id, p.name, p.whatsapp, 'propietario' role, 'dueño' how, NULL note, NULL contract_id, 0 ord
         FROM g_units u JOIN g_people p ON p.id = u.owner_id WHERE u.business_id = ? AND ${w}
       UNION ALL
       SELECT 'c' || c.id, NULL, u.id, u.name, p.id, p.name, p.whatsapp, 'inquilino', 'contrato', NULL, c.id, 1
         FROM g_contracts c JOIN g_units u ON u.id = c.unit_id JOIN g_people p ON p.id = c.tenant_id
         WHERE c.business_id = ? AND c.status = 'vigente' AND ${w}
       UNION ALL
       SELECT 'g' || c.id || '-' || p.id, NULL, u.id, u.name, p.id, p.name, p.whatsapp, 'garante', 'contrato', NULL, c.id, 2
         FROM g_contracts c JOIN json_each(c.guarantors) j JOIN g_units u ON u.id = c.unit_id JOIN g_people p ON p.id = j.value
         WHERE c.business_id = ? AND c.status = 'vigente' AND ${w}
       UNION ALL
       SELECT 'l' || l.id, l.id, u.id, u.name, p.id, p.name, p.whatsapp, l.role, 'vinculo', l.note, NULL, 3
         FROM g_links l JOIN g_units u ON u.id = l.unit_id JOIN g_people p ON p.id = l.person_id WHERE l.business_id = ? AND ${w}
     ) ORDER BY unit COLLATE NOCASE, CASE role WHEN 'propietario' THEN 0 WHEN 'inquilino' THEN 1 WHEN 'garante' THEN 2 ELSE 3 END, ord, name COLLATE NOCASE`,
  ).all(bizId, arg, bizId, arg, bizId, arg, bizId, arg) as unknown as GLink[];
  return rows;
}
