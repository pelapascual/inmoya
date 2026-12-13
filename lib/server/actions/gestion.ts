'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, now } from '../db';
import { requireBusiness } from '../auth';
import { createCharge, gestionPrice, waLink } from '../billing';
import { assignReceipt, settlementsFor } from '../gestion-docs';
import { BUILTIN } from '@/lib/gestion-templates';
import { ensureRents, logMsg, requireGestion, saveGFile, startTrial, type GContract } from '../gestion';
import { BILLS, CURRENCIES, EVERY, INDICES, MODALIDADES, PAYERS, ROLES, UNIT_TIPOS, addMonths, isDate, today } from '@/lib/gestion';

const t = (fd: FormData, k: string, max = 120) => String(fd.get(k) ?? '').trim().slice(0, max);
const opt = (fd: FormData, k: string, max = 120) => t(fd, k, max) || null;
const num = (fd: FormData, k: string) => {
  const s = String(fd.get(k) ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
};
const pick = <T extends readonly { id: string }[]>(list: T, v: string, d: T[number]['id']) => (list.some((x) => x.id === v) ? v : d);
const back = (fd: FormData, d: string) => {
  const b = t(fd, 'back', 200);
  return b.startsWith('/gestion') ? b : d;
};
const withOk = (url: string, ok: string) => url + (url.includes('?') ? '&' : '?') + 'ok=' + ok;

// ——— Alta del módulo ———
export async function activateTrial() {
  const { biz } = await requireBusiness('/gestion/alta');
  startTrial(biz.id);
  redirect('/gestion?ok=bienvenida');
}

/** "No me interesa": oculta la oferta de Gestión del panel de Negocios. */
export async function hideGestionOffer() {
  const { biz } = await requireBusiness();
  const st = JSON.parse(biz.settings || '{}');
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...st, gesOffer: 'oculta' }), biz.id);
  redirect('/panel');
}

/** Contratar (o renovar) el abono: genera el cobro y lleva a Pagos, donde se paga como cualquier otro. */
export async function subscribeGestion() {
  const { biz } = await requireBusiness('/gestion/alta');
  const open = db().prepare("SELECT id FROM charges WHERE business_id = ? AND kind = 'gestion' AND status IN ('pendiente','rechazado','informado')").get(biz.id) as { id: number } | undefined;
  const label = new Date().toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  const gp = gestionPrice();
  const cid = open?.id ?? createCharge({ bizId: biz.id, kind: 'gestion', concept: `inmoya Gestión · ${label}${gp.off ? ` (${gp.off}% off)` : ''}`, amount: gp.final, dueDays: 5 });
  redirect(`/gestion/pagos?c=${cid}`);
}

export async function cancelGestion() {
  const { biz } = await requireBusiness('/gestion/alta');
  db().prepare("UPDATE businesses SET gestion_status = 'baja' WHERE id = ? AND gestion_status = 'activa'").run(biz.id);
  redirect('/gestion/activar?ok=baja');
}

/** Datos de la cuenta (nombre, contacto y CUIT para la factura). */
export async function saveGestionAccount(fd: FormData) {
  const { biz } = await requireBusiness('/gestion/alta');
  const name = t(fd, 'name', 80);
  if (name.length >= 2) db().prepare('UPDATE businesses SET name = ?, whatsapp = ?, email = COALESCE(?, email), cuit = ? WHERE id = ?').run(name, opt(fd, 'whatsapp', 20), opt(fd, 'email', 120), opt(fd, 'cuit', 13), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect('/gestion/activar?ok=datos');
}

// ——— Personas ———
export async function savePerson(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id')) || 0;
  const name = t(fd, 'name', 120);
  if (!name) redirect(withOk(back(fd, '/gestion/personas'), 'falta-nombre'));
  const v = [pick(ROLES, t(fd, 'role'), 'inquilino'), name, opt(fd, 'doc', 20), opt(fd, 'cuit', 20), opt(fd, 'whatsapp', 30), opt(fd, 'email', 120), opt(fd, 'address', 200), opt(fd, 'notes', 2000)];
  let pid = id;
  if (id) db().prepare('UPDATE g_people SET role=?, name=?, doc=?, cuit=?, whatsapp=?, email=?, address=?, notes=? WHERE id = ? AND business_id = ?').run(...v, id, biz.id);
  else pid = Number(db().prepare('INSERT INTO g_people (role, name, doc, cuit, whatsapp, email, address, notes, business_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(...v, biz.id, now()).lastInsertRowid);
  revalidatePath('/gestion', 'layout');
  redirect(withOk(t(fd, 'back', 200).startsWith('/gestion') ? back(fd, '') : `/gestion/personas/${pid}`, 'guardado'));
}

export async function deletePerson(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_people WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  redirect('/gestion/personas?ok=borrado');
}

// ——— Propiedades administradas ———
export async function saveUnit(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id')) || 0;
  const name = t(fd, 'name', 120);
  if (!name) redirect(withOk(back(fd, '/gestion/propiedades'), 'falta-nombre'));
  const owner = Number(fd.get('owner_id')) || null;
  const ownerOk = owner && db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(owner, biz.id) ? owner : null;
  const listing = Number(fd.get('listing_id')) || null;
  const listingOk = listing && db().prepare('SELECT 1 FROM listings WHERE id = ? AND business_id = ?').get(listing, biz.id) ? listing : null;
  const tipo = (UNIT_TIPOS as readonly string[]).includes(t(fd, 'tipo')) ? t(fd, 'tipo') : 'Otro';
  const v = [name, tipo, pick(MODALIDADES, t(fd, 'modalidad'), 'mensual'), opt(fd, 'address', 200), opt(fd, 'zona', 80), opt(fd, 'notes', 2000), ownerOk, listingOk];
  let uid = id;
  if (id) db().prepare('UPDATE g_units SET name=?, tipo=?, modalidad=?, address=?, zona=?, notes=?, owner_id=?, listing_id=? WHERE id = ? AND business_id = ?').run(...v, id, biz.id);
  else uid = Number(db().prepare('INSERT INTO g_units (name, tipo, modalidad, address, zona, notes, owner_id, listing_id, business_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(...v, biz.id, now()).lastInsertRowid);
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/propiedades/${uid}?ok=guardado`);
}

export async function deleteUnit(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_units WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  redirect('/gestion/propiedades?ok=borrado');
}

// ——— Contratos ———
const LISTING_TIPO: Record<string, string> = { Casa: 'Casa', Depto: 'Depto', PH: 'PH', Oficina: 'Oficina', Local: 'Local', Consultorio: 'Consultorio', Cochera: 'Cochera', Galpon: 'Galpon', Quinta: 'Quinta', Hotel: 'Cabaña', Terreno: 'Terreno' };

/** Crea (o reusa) la propiedad administrada a partir de un aviso del negocio. */
function unitFromListing(bizId: number, listingId: number) {
  const ex = db().prepare('SELECT id FROM g_units WHERE business_id = ? AND listing_id = ?').get(bizId, listingId) as { id: number } | undefined;
  if (ex) return ex.id;
  const l = db().prepare('SELECT id, title, tipo, calle, barrio, zona FROM listings WHERE id = ? AND business_id = ?').get(listingId, bizId) as { id: number; title: string | null; tipo: string; calle: string | null; barrio: string | null; zona: string } | undefined;
  if (!l) return 0;
  const tipo = LISTING_TIPO[l.tipo] ?? 'Otro';
  const name = (l.title || `${tipo === 'Depto' ? 'Depto' : tipo} ${l.calle || l.barrio || ''}`).trim().slice(0, 120);
  return Number(db().prepare('INSERT INTO g_units (business_id, listing_id, name, tipo, modalidad, address, zona, created_at) VALUES (?,?,?,?,?,?,?,?)').run(
    bizId, l.id, name, tipo, ['Oficina', 'Local', 'Consultorio', 'Galpon'].includes(tipo) ? 'comercial' : 'mensual', l.calle, l.barrio, now(),
  ).lastInsertRowid);
}

/** Pasa a inquilino a quien hizo la consulta por el aviso. */
function personFromLead(bizId: number, leadId: number) {
  const l = db().prepare('SELECT name, contact FROM leads WHERE id = ? AND business_id = ?').get(leadId, bizId) as { name: string; contact: string } | undefined;
  if (!l) return null;
  const mail = l.contact.includes('@') ? l.contact.trim() : null;
  return Number(db().prepare("INSERT INTO g_people (business_id, role, name, whatsapp, email, created_at) VALUES (?, 'inquilino', ?, ?, ?, ?)").run(bizId, l.name.slice(0, 120), mail ? null : l.contact.slice(0, 30), mail, now()).lastInsertRowid);
}

export async function saveContract(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id')) || 0;
  // La propiedad puede venir de un aviso publicado que se acaba de alquilar ("listing:ID"): se crea enlazada.
  const rawUnit = t(fd, 'unit_id', 30);
  const unit = rawUnit.startsWith('listing:') ? unitFromListing(biz.id, Number(rawUnit.slice(8))) : Number(rawUnit);
  if (!unit || !db().prepare('SELECT 1 FROM g_units WHERE id = ? AND business_id = ?').get(unit, biz.id)) redirect(withOk(back(fd, '/gestion/contratos/nuevo'), 'falta-propiedad'));
  // Inquilino: elegido de la lista, sacado de una consulta del aviso ("lead:ID") o cargado en el momento.
  const rawTenant = t(fd, 'tenant_id', 30);
  let tenant = rawTenant.startsWith('lead:') ? personFromLead(biz.id, Number(rawTenant.slice(5))) : Number(rawTenant) || null;
  if (tenant && !db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(tenant, biz.id)) tenant = null;
  const newName = t(fd, 'tenant_name', 120);
  if (!tenant && newName) {
    tenant = Number(db().prepare("INSERT INTO g_people (business_id, role, name, doc, whatsapp, email, created_at) VALUES (?, 'inquilino', ?, ?, ?, ?, ?)").run(biz.id, newName, opt(fd, 'tenant_doc', 20), opt(fd, 'tenant_wa', 30), opt(fd, 'tenant_email', 120), now()).lastInsertRowid);
  }
  const start = t(fd, 'start', 10);
  const months = Math.max(1, Math.min(240, Number(fd.get('months')) || 0));
  const end = isDate(t(fd, 'end', 10)) ? t(fd, 'end', 10) : isDate(start) && months ? addMonths(start, months) : '';
  const rent = Math.round(num(fd, 'rent'));
  if (!isDate(start) || !isDate(end) || end <= start || rent <= 0) redirect(withOk(back(fd, '/gestion/contratos/nuevo'), 'faltan-datos'));
  const guarantors = fd.getAll('guarantors').map(Number).filter((g) => g && db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(g, biz.id));
  const every = Number(fd.get('index_every'));
  const v = [
    unit, tenant, JSON.stringify(guarantors), start, end, rent, pick(CURRENCIES, t(fd, 'currency'), 'ARS'), Math.round(num(fd, 'deposit')),
    Math.max(1, Math.min(28, Number(fd.get('pay_day')) || 10)), pick(INDICES, t(fd, 'index_kind'), 'ipc'), (EVERY as readonly number[]).includes(every) ? every : 3,
    Math.max(0, Math.min(500, num(fd, 'index_pct'))), Math.max(0, Math.min(100, num(fd, 'commission'))), opt(fd, 'notes', 4000),
  ];
  let cid = id;
  if (id) {
    db().prepare('UPDATE g_contracts SET unit_id=?, tenant_id=?, guarantors=?, start=?, end=?, rent=?, currency=?, deposit=?, pay_day=?, index_kind=?, index_every=?, index_pct=?, commission=?, notes=? WHERE id = ? AND business_id = ?').run(...v, id, biz.id);
    // Las cuotas que todavía no se pagaron toman el monto nuevo.
    db().prepare("UPDATE g_rents SET amount = ? WHERE contract_id = ? AND status = 'pendiente' AND period >= ?").run(rent, id, today().slice(0, 7));
  } else {
    cid = Number(db().prepare('INSERT INTO g_contracts (unit_id, tenant_id, guarantors, start, end, rent, currency, deposit, pay_day, index_kind, index_every, index_pct, commission, notes, business_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...v, biz.id, now()).lastInsertRowid);
  }
  const file = fd.get('file');
  if (file instanceof File && file.size) {
    try {
      const rel = await saveGFile(biz.id, 'contrato', file);
      if (rel) db().prepare('UPDATE g_contracts SET file = ? WHERE id = ?').run(rel, cid);
    } catch {
      redirect(`/gestion/contratos/${cid}?ok=archivo-mal`);
    }
  }
  ensureRents(biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/contratos/${cid}?ok=guardado`);
}

export async function uploadContractFile(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size || !db().prepare('SELECT 1 FROM g_contracts WHERE id = ? AND business_id = ?').get(id, biz.id)) redirect(`/gestion/contratos/${id}`);
  let ok = 'archivo';
  try {
    const rel = await saveGFile(biz.id, 'contrato', file as File);
    db().prepare('UPDATE g_contracts SET file = ? WHERE id = ?').run(rel, id);
  } catch {
    ok = 'archivo-mal';
  }
  redirect(`/gestion/contratos/${id}?ok=${ok}`);
}

export async function setContractStatus(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const st = ['vigente', 'finalizado', 'rescindido'].includes(t(fd, 'status')) ? t(fd, 'status') : 'vigente';
  db().prepare('UPDATE g_contracts SET status = ? WHERE id = ? AND business_id = ?').run(st, id, biz.id);
  // Al terminar, las cuotas futuras que no se pagaron dejan de existir.
  if (st !== 'vigente') db().prepare("DELETE FROM g_rents WHERE contract_id = ? AND status = 'pendiente' AND period > ?").run(id, today().slice(0, 7));
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/contratos/${id}?ok=estado`);
}

export async function deleteContract(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_contracts WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect('/gestion/contratos?ok=borrado');
}

/** Aplica un ajuste: por porcentaje o por los valores del índice al inicio y al final del período. */
export async function applyAdjustment(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const c = db().prepare('SELECT * FROM g_contracts WHERE id = ? AND business_id = ?').get(id, biz.id) as GContract | undefined;
  if (!c) redirect('/gestion/contratos');
  const from = num(fd, 'idx_from');
  const to = num(fd, 'idx_to');
  let pct = num(fd, 'pct');
  if (from > 0 && to > 0) pct = (to / from - 1) * 100;
  const date = isDate(t(fd, 'date', 10)) ? t(fd, 'date', 10) : today();
  const manual = Math.round(num(fd, 'new_amount'));
  const next = manual > 0 ? manual : Math.round(c.rent * (1 + pct / 100));
  if (manual > 0) pct = (manual / c.rent - 1) * 100;
  if (!(next > 0) || Math.abs(pct) > 1000) redirect(`/gestion/contratos/${id}?ok=ajuste-mal`);
  db().prepare('UPDATE g_contracts SET rent = ?, last_adjust = ? WHERE id = ?').run(next, date, id);
  db().prepare('INSERT INTO g_adjustments (contract_id, date, from_amount, to_amount, pct, index_kind, note, ts) VALUES (?,?,?,?,?,?,?,?)').run(id, date, c.rent, next, Math.round(pct * 100) / 100, c.index_kind, opt(fd, 'note', 300), now());
  db().prepare("UPDATE g_rents SET amount = ? WHERE contract_id = ? AND status = 'pendiente' AND period >= ?").run(next, id, date.slice(0, 7));
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/contratos/${id}?ok=ajuste&msg=aumento`);
}

// ——— Cuotas ———
export async function payRent(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const r = db().prepare('SELECT amount FROM g_rents WHERE id = ? AND business_id = ?').get(id, biz.id) as { amount: number } | undefined;
  if (r) {
    const paid = Math.round(num(fd, 'paid')) || r.amount;
    db().prepare('UPDATE g_rents SET status = ?, paid = ?, paid_at = ?, method = ?, note = ? WHERE id = ?').run(paid >= r.amount ? 'pagado' : 'parcial', paid, now(), opt(fd, 'method', 40) ?? 'transferencia', opt(fd, 'note', 300), id);
    assignReceipt(biz.id, id);
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/cobros'), 'cobrado'));
}

export async function unpayRent(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare("UPDATE g_rents SET status = 'pendiente', paid = 0, paid_at = NULL, method = NULL WHERE id = ? AND business_id = ?").run(Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(back(fd, '/gestion/cobros'));
}

export async function setRentAmount(fd: FormData) {
  const { biz } = await requireGestion();
  const amount = Math.round(num(fd, 'amount'));
  if (amount > 0) db().prepare("UPDATE g_rents SET amount = ? WHERE id = ? AND business_id = ? AND status != 'pagado'").run(amount, Number(fd.get('id')), biz.id);
  redirect(back(fd, '/gestion/cobros'));
}

// ——— Impuestos y servicios ———
export async function saveBill(fd: FormData) {
  const { biz } = await requireGestion();
  const unit = Number(fd.get('unit_id'));
  if (!db().prepare('SELECT 1 FROM g_units WHERE id = ? AND business_id = ?').get(unit, biz.id)) redirect(withOk(back(fd, '/gestion/impuestos'), 'falta-propiedad'));
  const due = isDate(t(fd, 'due', 10)) ? t(fd, 'due', 10) : null;
  const period = /^\d{4}-\d{2}$/.test(t(fd, 'period', 7)) ? t(fd, 'period', 7) : due?.slice(0, 7) ?? null;
  const paid = fd.get('paid') === 'on';
  const r = db().prepare('INSERT INTO g_bills (business_id, unit_id, kind, period, amount, due, payer, status, paid_at, note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)').run(
    biz.id, unit, pick(BILLS, t(fd, 'kind'), 'otro'), period, Math.round(num(fd, 'amount')), due, pick(PAYERS, t(fd, 'payer'), 'inquilino'), paid ? 'pagado' : 'pendiente', paid ? now() : null, opt(fd, 'note', 300), now(),
  );
  const file = fd.get('receipt');
  if (file instanceof File && file.size) {
    try {
      const rel = await saveGFile(biz.id, 'boleta', file);
      db().prepare('UPDATE g_bills SET receipt = ? WHERE id = ?').run(rel, Number(r.lastInsertRowid));
    } catch {
      redirect(withOk(back(fd, '/gestion/impuestos'), 'archivo-mal'));
    }
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos'), 'boleta'));
}

export async function payBill(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const b = db().prepare('SELECT id FROM g_bills WHERE id = ? AND business_id = ?').get(id, biz.id);
  if (b) {
    const file = fd.get('receipt');
    let rel: string | null = null;
    if (file instanceof File && file.size) {
      try {
        rel = await saveGFile(biz.id, 'boleta', file);
      } catch {
        redirect(withOk(back(fd, '/gestion/impuestos'), 'archivo-mal'));
      }
    }
    db().prepare("UPDATE g_bills SET status = 'pagado', paid_at = ?, receipt = COALESCE(?, receipt) WHERE id = ?").run(now(), rel, id);
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos'), 'pagada'));
}

export async function unpayBill(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare("UPDATE g_bills SET status = 'pendiente', paid_at = NULL WHERE id = ? AND business_id = ?").run(Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(back(fd, '/gestion/impuestos'));
}

/** Copia la boleta para el mes siguiente (mismo impuesto, misma propiedad, vencimiento un mes después). */
export async function repeatBill(fd: FormData) {
  const { biz } = await requireGestion();
  const b = db().prepare('SELECT * FROM g_bills WHERE id = ? AND business_id = ?').get(Number(fd.get('id')), biz.id) as { unit_id: number; kind: string; period: string | null; amount: number; due: string | null; payer: string; note: string | null } | undefined;
  if (b) {
    const due = b.due ? addMonths(b.due, 1) : null;
    const period = b.period ? addMonths(b.period + '-01', 1).slice(0, 7) : due?.slice(0, 7) ?? null;
    db().prepare('INSERT INTO g_bills (business_id, unit_id, kind, period, amount, due, payer, note, created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(biz.id, b.unit_id, b.kind, period, b.amount, due, b.payer, b.note, now());
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos'), 'repetida'));
}

export async function deleteBill(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_bills WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(back(fd, '/gestion/impuestos'));
}

// ——— Mensajes ———
/** Anota el mensaje en el historial y abre WhatsApp con el texto listo para mandar. */
export async function sendWhatsApp(fd: FormData) {
  const { biz } = await requireGestion();
  const person = Number(fd.get('person_id')) || null;
  const p = person ? (db().prepare('SELECT id, whatsapp FROM g_people WHERE id = ? AND business_id = ?').get(person, biz.id) as { id: number; whatsapp: string | null } | undefined) : undefined;
  const text = t(fd, 'text', 2000);
  if (!p?.whatsapp || !text) redirect(withOk(back(fd, '/gestion/mensajes'), 'sin-whatsapp'));
  const contract = Number(fd.get('contract_id')) || null;
  logMsg(biz.id, { person: p!.id, contract: contract && db().prepare('SELECT 1 FROM g_contracts WHERE id = ? AND business_id = ?').get(contract, biz.id) ? contract : null, kind: t(fd, 'kind', 30) || 'libre', text });
  redirect(waLink(p!.whatsapp, text));
}

// ——— Plantillas de contrato ———
export async function saveTemplate(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id')) || 0;
  const name = t(fd, 'name', 80) || 'Mi modelo';
  const body = String(fd.get('body') ?? '').slice(0, 60000);
  if (!body.trim()) redirect('/gestion/plantillas?ok=vacia');
  let tid = id;
  if (id) db().prepare('UPDATE g_templates SET name = ?, body = ?, updated_at = ? WHERE id = ? AND business_id = ?').run(name, body, now(), id, biz.id);
  else tid = Number(db().prepare('INSERT INTO g_templates (business_id, name, body, created_at, updated_at) VALUES (?,?,?,?,?)').run(biz.id, name, body, now(), now()).lastInsertRowid);
  revalidatePath('/gestion/plantillas');
  redirect(`/gestion/plantillas?ok=guardada&ver=${tid}`);
}

/** Copia un modelo de base para editarlo como propio. */
export async function copyTemplate(fd: FormData) {
  const { biz } = await requireGestion();
  const b = BUILTIN.find((x) => `b-${x.id}` === t(fd, 'id', 40));
  if (!b) redirect('/gestion/plantillas');
  const id = Number(db().prepare('INSERT INTO g_templates (business_id, name, body, created_at, updated_at) VALUES (?,?,?,?,?)').run(biz.id, `${b.name} (mío)`, b.body, now(), now()).lastInsertRowid);
  redirect(`/gestion/plantillas?editar=${id}`);
}

export async function deleteTemplate(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_templates WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  redirect('/gestion/plantillas?ok=borrada');
}

// ——— Liquidaciones ———
/** Marca la liquidación del mes como transferida al dueño y guarda cómo quedó (por si después cambia algo). */
export async function markSettlement(fd: FormData) {
  const { biz } = await requireGestion();
  const period = /^\d{4}-\d{2}$/.test(t(fd, 'period', 7)) ? t(fd, 'period', 7) : today().slice(0, 7);
  const s = settlementsFor(biz.id, period, Number(fd.get('owner')))[0];
  if (s) {
    db().prepare(
      `INSERT INTO g_settlements (business_id, owner_id, period, income, commission, expenses, total, detail, status, paid_at, created_at)
       VALUES (?,?,?,?,?,?,?,?, 'transferida', ?, ?)
       ON CONFLICT (business_id, owner_id, period) DO UPDATE SET income = excluded.income, commission = excluded.commission, expenses = excluded.expenses,
       total = excluded.total, detail = excluded.detail, status = 'transferida', paid_at = excluded.paid_at`,
    ).run(biz.id, s.owner.id, period, s.income, s.commission, s.expenses, s.total, JSON.stringify(s.lines), now(), now());
  }
  revalidatePath('/gestion/liquidaciones');
  redirect(`/gestion/liquidaciones?mes=${period}&ok=transferida`);
}

export async function unmarkSettlement(fd: FormData) {
  const { biz } = await requireGestion();
  const period = t(fd, 'period', 7);
  db().prepare('DELETE FROM g_settlements WHERE business_id = ? AND owner_id = ? AND period = ?').run(biz.id, Number(fd.get('owner')), period);
  revalidatePath('/gestion/liquidaciones');
  redirect(`/gestion/liquidaciones?mes=${period}`);
}
