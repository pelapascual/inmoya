'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, now } from '../db';
import { requireBusiness } from '../auth';
import { createCharge, gestionBonusOf, gestionPriceFor, waLink } from '../billing';
import { assignReceipt, settlementsFor } from '../gestion-docs';
import { BUILTIN } from '@/lib/gestion-templates';
import { gconf, inviteText, portalFor, portalUrl } from '../portal';
import { savePhoto } from '../photos';
import { gmpWhoAmI } from '../gestion-mp';
import { mailReport } from '../report-mail';
import { sendLater } from '../mail';
import { type GPerson, ensureRents, logMsg, markPastRentsPaid, PAST_NOTE, requireGestion, saveGFile, startTrial, type GContract } from '../gestion';
import { BILLS, CHANNELS, catOf, addDays, CURRENCIES, EVERY, INDICES, MODALIDADES, PAYERS, ROLES, UNIT_TIPOS, addMonths, isDate, thisPeriod, today } from '@/lib/gestion';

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
/** % del gasto que le toca a quien lo paga (1 a 100; vacío = todo). */
const shareOf = (fd: FormData) => { const n = Math.round(num(fd, 'share')); return n >= 1 && n <= 100 ? n : 100; };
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
  const gp = gestionPriceFor(biz.settings);
  // 100% bonificado: no hay nada que pagar, queda activo como de regalo.
  if (!open && gp.bonus >= 100) {
    db().prepare("UPDATE businesses SET gestion_status = 'cortesia', gestion_until = ? WHERE id = ?").run(gestionBonusOf(biz.settings)?.until ?? null, biz.id);
    redirect('/gestion');
  }
  const cid = open?.id ?? createCharge({ bizId: biz.id, kind: 'gestion', concept: `inmoya Gestión · ${label}${gp.bonus ? ` (${gp.bonus}% bonificado)` : gp.off ? ` (${gp.off}% off)` : ''}`, amount: gp.final, dueDays: 5 });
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

// ——— Vínculos persona ↔ propiedad ———
/** Vincula una persona (existente o nueva) con una propiedad. Si es propietario y la propiedad no tiene dueño, pasa a ser el dueño principal. */
export async function linkPerson(fd: FormData) {
  const { biz } = await requireGestion();
  const unit = db().prepare('SELECT id, owner_id FROM g_units WHERE id = ? AND business_id = ?').get(Number(fd.get('unit')), biz.id) as { id: number; owner_id: number | null } | undefined;
  const role = pick(ROLES, t(fd, 'role'), 'contacto');
  const to = back(fd, unit ? `/gestion/propiedades/${unit.id}` : '/gestion/propiedades');
  if (!unit) redirect(withOk(to, 'elegi-propiedad'));
  let pid = Number(fd.get('person')) || 0;
  if (pid && !db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(pid, biz.id)) pid = 0;
  const newName = t(fd, 'new_name', 120);
  if (!pid && newName) {
    pid = Number(db().prepare('INSERT INTO g_people (role, name, whatsapp, business_id, created_at) VALUES (?,?,?,?,?)').run(role, newName, opt(fd, 'new_whatsapp', 30), biz.id, now()).lastInsertRowid);
  }
  if (!pid) redirect(withOk(to, 'elegi-persona'));
  const note = opt(fd, 'note', 120);
  if (role === 'propietario' && !unit.owner_id) {
    db().prepare('UPDATE g_units SET owner_id = ? WHERE id = ?').run(pid, unit.id);
  } else if (!(role === 'propietario' && unit.owner_id === pid)) {
    db().prepare('INSERT INTO g_links (business_id, unit_id, person_id, role, note, created_at) VALUES (?,?,?,?,?,?) ON CONFLICT (unit_id, person_id, role) DO UPDATE SET note = excluded.note')
      .run(biz.id, unit.id, pid, role, note, now());
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(to, 'vinculado'));
}

/** Saca un vínculo a mano, o deja la propiedad sin dueño principal. */
export async function unlinkPerson(fd: FormData) {
  const { biz } = await requireGestion();
  const to = back(fd, '/gestion/propiedades');
  const link = Number(fd.get('link')) || 0;
  if (link) db().prepare('DELETE FROM g_links WHERE id = ? AND business_id = ?').run(link, biz.id);
  else {
    const unit = Number(fd.get('owner_of')) || 0;
    // Si había copropietarios, el primero pasa a ser el dueño principal.
    const next = db().prepare("SELECT id, person_id FROM g_links WHERE unit_id = ? AND business_id = ? AND role = 'propietario' ORDER BY id LIMIT 1").get(unit, biz.id) as { id: number; person_id: number } | undefined;
    db().prepare('UPDATE g_units SET owner_id = ? WHERE id = ? AND business_id = ?').run(next?.person_id ?? null, unit, biz.id);
    if (next) db().prepare('DELETE FROM g_links WHERE id = ?').run(next.id);
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(to, 'desvinculado'));
}

// ——— Contratos ———
const LISTING_TIPO: Record<string, string> = { Casa: 'Casa', Depto: 'Depto', PH: 'PH', Oficina: 'Oficina', Local: 'Local', Consultorio: 'Consultorio', Cochera: 'Cochera', Galpon: 'Galpon', Quinta: 'Quinta', Hotel: 'Cabaña', Terreno: 'Terreno', Fondo: 'Fondo', Finca: 'Finca', Estancia: 'Finca' };

/** Crea (o reusa) la propiedad administrada a partir de un aviso del negocio. */
function unitFromListing(bizId: number, listingId: number) {
  const ex = db().prepare('SELECT id FROM g_units WHERE business_id = ? AND listing_id = ?').get(bizId, listingId) as { id: number } | undefined;
  if (ex) return ex.id;
  const l = db().prepare('SELECT id, title, tipo, calle, barrio, zona FROM listings WHERE id = ? AND business_id = ?').get(listingId, bizId) as { id: number; title: string | null; tipo: string; calle: string | null; barrio: string | null; zona: string } | undefined;
  if (!l) return 0;
  const tipo = LISTING_TIPO[l.tipo] ?? 'Otro';
  const name = (l.title || `${tipo === 'Depto' ? 'Depto' : tipo} ${l.calle || l.barrio || ''}`).trim().slice(0, 120);
  return Number(db().prepare('INSERT INTO g_units (business_id, listing_id, name, tipo, modalidad, address, zona, created_at) VALUES (?,?,?,?,?,?,?,?)').run(
    bizId, l.id, name, tipo, ['Oficina', 'Local', 'Consultorio', 'Galpon', 'Fondo'].includes(tipo) ? 'comercial' : 'mensual', l.calle, l.barrio, now(),
  ).lastInsertRowid);
}

/** Pasa a inquilino a quien hizo la consulta por el aviso (si ya estaba cargado con ese contacto, lo reusa). */
function personFromLead(bizId: number, leadId: number) {
  const l = db().prepare('SELECT name, contact FROM leads WHERE id = ? AND business_id = ?').get(leadId, bizId) as { name: string; contact: string } | undefined;
  if (!l) return null;
  const mail = l.contact.includes('@') ? l.contact.trim() : null;
  const ex = db().prepare('SELECT id FROM g_people WHERE business_id = ? AND (whatsapp = ? OR email = ?)').get(bizId, mail ? '' : l.contact.slice(0, 30), mail ?? '') as { id: number } | undefined;
  if (ex) return ex.id;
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
  // Administración que venía de antes: desde cuándo la administramos (las cuotas arrancan ahí), el último aumento y el alquiler al empezar.
  const sinceRaw = t(fd, 'since', 10);
  const since = isDate(sinceRaw) && sinceRaw < end ? sinceRaw : null;
  const laRaw = t(fd, 'last_adjust', 10);
  const lastAdjust = isDate(laRaw) && laRaw > start && laRaw < end ? laRaw : null;
  const rentStart = Math.round(num(fd, 'rent_start'));
  const guarantors = fd.getAll('guarantors').map(Number).filter((g) => g && db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(g, biz.id));
  const every = Number(fd.get('index_every'));
  const v = [
    unit, tenant, JSON.stringify(guarantors), start, end, rent, pick(CURRENCIES, t(fd, 'currency'), 'ARS'), Math.round(num(fd, 'deposit')),
    Math.max(1, Math.min(28, Number(fd.get('pay_day')) || 10)), pick(INDICES, t(fd, 'index_kind'), 'ipc'), (EVERY as readonly number[]).includes(every) ? every : 3,
    Math.max(0, Math.min(500, num(fd, 'index_pct'))), Math.max(0, Math.min(100, num(fd, 'commission'))), opt(fd, 'notes', 4000), since, lastAdjust,
  ];
  let cid = id;
  if (id) {
    db().prepare('UPDATE g_contracts SET unit_id=?, tenant_id=?, guarantors=?, start=?, end=?, rent=?, currency=?, deposit=?, pay_day=?, index_kind=?, index_every=?, index_pct=?, commission=?, notes=?, since=?, last_adjust=? WHERE id = ? AND business_id = ?').run(...v, id, biz.id);
    // Las cuotas que todavía no se pagaron toman el monto nuevo.
    db().prepare("UPDATE g_rents SET amount = ? WHERE contract_id = ? AND status = 'pendiente' AND period >= ?").run(rent, id, today().slice(0, 7));
    ensureRents(biz.id);
  } else {
    cid = Number(db().prepare('INSERT INTO g_contracts (unit_id, tenant_id, guarantors, start, end, rent, currency, deposit, pay_day, index_kind, index_every, index_pct, commission, notes, since, last_adjust, business_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...v, biz.id, now()).lastInsertRowid);
    ensureRents(biz.id);
    if (since && since.slice(0, 7) < thisPeriod()) {
      // Si cambió de monto en el último aumento, los meses de antes van con el alquiler de entonces y el aumento queda en el historial.
      if (lastAdjust && rentStart > 0 && rentStart !== rent) {
        db().prepare('INSERT INTO g_adjustments (contract_id, date, from_amount, to_amount, pct, index_kind, note, ts) VALUES (?,?,?,?,?,?,?,?)')
          .run(cid, lastAdjust, rentStart, rent, Math.round((rent / rentStart - 1) * 10000) / 100, String(v[9]), 'Cargado al pasar la administración a inmoya', now());
        db().prepare("UPDATE g_rents SET amount = ? WHERE contract_id = ? AND status != 'pagado' AND period < ?").run(rentStart, cid, lastAdjust.slice(0, 7));
      }
      // Los meses anteriores a este ya se cobraron por fuera: quedan como cobrados (se pueden desmarcar uno por uno).
      if (fd.get('past_paid') === 'on') markPastRentsPaid(biz.id, cid);
    }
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
  // Un aumento viejo (anterior al último cargado, típico al pasar una administración que venía de antes) parte del monto
  // de ese mes y solo cambia las cuotas hasta el aumento siguiente; el alquiler actual del contrato no se toca.
  const later = c.last_adjust && date < c.last_adjust
    ? (db().prepare('SELECT MIN(date) d FROM g_adjustments WHERE contract_id = ? AND date > ?').get(id, date) as { d: string | null }).d ?? c.last_adjust
    : null;
  const base = later ? ((db().prepare('SELECT amount FROM g_rents WHERE contract_id = ? AND period = ?').get(id, date.slice(0, 7)) as { amount: number } | undefined)?.amount ?? c.rent) : c.rent;
  const manual = Math.round(num(fd, 'new_amount'));
  const next = manual > 0 ? manual : Math.round(base * (1 + pct / 100));
  if (manual > 0) pct = (manual / base - 1) * 100;
  if (!(next > 0) || Math.abs(pct) > 1000) redirect(`/gestion/contratos/${id}?ok=ajuste-mal`);
  if (!later) db().prepare('UPDATE g_contracts SET rent = ?, last_adjust = ? WHERE id = ?').run(next, date, id);
  // El aumento siguiente ahora parte de este monto: se corrige su "antes" y su porcentaje.
  else db().prepare('UPDATE g_adjustments SET from_amount = ?1, pct = ROUND((to_amount / ?1 - 1) * 10000) / 100 WHERE contract_id = ?2 AND date = ?3').run(next, id, later);
  db().prepare('INSERT INTO g_adjustments (contract_id, date, from_amount, to_amount, pct, index_kind, note, ts) VALUES (?,?,?,?,?,?,?,?)').run(id, date, base, next, Math.round(pct * 100) / 100, c.index_kind, opt(fd, 'note', 300), now());
  // Toma el monto nuevo lo pendiente y lo que se marcó como cobrado al pasar la administración (no tiene recibo de inmoya).
  db().prepare(
    `UPDATE g_rents SET amount = ?1, paid = CASE WHEN status = 'pagado' THEN ?1 ELSE paid END
     WHERE contract_id = ?2 AND period >= ?3 AND period < ?4 AND (status = 'pendiente' OR (status = 'pagado' AND receipt_no IS NULL AND note = ?5))`,
  ).run(next, id, date.slice(0, 7), later ? later.slice(0, 7) : '9999-99', PAST_NOTE);
  revalidatePath('/gestion', 'layout');
  redirect(later ? `/gestion/contratos/${id}?ok=ajuste-viejo` : `/gestion/contratos/${id}?ok=ajuste&msg=aumento`);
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

/** Administraciones que venían de antes: marcar de una todas las cuotas anteriores a este mes como cobradas. */
export async function payPastRents(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  if (db().prepare('SELECT 1 FROM g_contracts WHERE id = ? AND business_id = ?').get(id, biz.id)) markPastRentsPaid(biz.id, id);
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/contratos/${id}?ok=historial`);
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
  const kind = pick(BILLS, t(fd, 'kind'), 'otro');
  const r = db().prepare('INSERT INTO g_bills (category, business_id, unit_id, kind, period, amount, due, payer, share, status, paid_at, note, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    catOf(kind), biz.id, unit, kind, period, Math.round(num(fd, 'amount')), due, pick(PAYERS, t(fd, 'payer'), 'inquilino'), shareOf(fd), paid ? 'pagado' : 'pendiente', paid ? now() : null, opt(fd, 'note', 300), now(),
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

/** Cambiar quién paga un gasto y cuánto le toca (el resto va a la otra parte). */
export async function setBillPayer(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('UPDATE g_bills SET payer = ?, share = ? WHERE id = ? AND business_id = ?').run(pick(PAYERS, t(fd, 'payer'), 'inquilino'), shareOf(fd), Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos'), 'reparto'));
}

/** Copia la boleta para el mes siguiente (mismo impuesto, misma propiedad, vencimiento un mes después). */
export async function repeatBill(fd: FormData) {
  const { biz } = await requireGestion();
  const b = db().prepare('SELECT * FROM g_bills WHERE id = ? AND business_id = ?').get(Number(fd.get('id')), biz.id) as { unit_id: number; kind: string; category: string; period: string | null; amount: number; due: string | null; payer: string; share: number; note: string | null; contract_id: number | null } | undefined;
  if (b) {
    const due = b.due ? addMonths(b.due, 1) : null;
    const period = b.period ? addMonths(b.period + '-01', 1).slice(0, 7) : due?.slice(0, 7) ?? null;
    db().prepare('INSERT INTO g_bills (business_id, unit_id, kind, category, period, amount, due, payer, share, note, contract_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').run(biz.id, b.unit_id, b.kind, b.category, period, b.amount, due, b.payer, b.share ?? 100, b.note, b.contract_id, now());
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos'), 'repetida'));
}

/** Gasto que cargó el inquilino: la inmobiliaria (o el super admin) lo aprueba o lo rechaza con un motivo. */
export async function reviewBill(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id'));
  const ok = t(fd, 'decision', 10) === 'aprobar';
  const b = db().prepare('SELECT b.id, b.kind, b.amount, b.contract_id, u.name unit FROM g_bills b JOIN g_units u ON u.id = b.unit_id WHERE b.id = ? AND b.business_id = ?').get(id, biz.id) as { id: number; kind: string; amount: number; contract_id: number | null; unit: string } | undefined;
  if (b) {
    // Al aprobar se puede corregir quién lo paga (por ejemplo, una reparación que corre por cuenta del dueño).
    const payer = PAYERS.some((p) => p.id === t(fd, 'payer')) ? t(fd, 'payer') : null;
    db().prepare('UPDATE g_bills SET approval = ?, review_note = ?, payer = COALESCE(?, payer), share = COALESCE(?, share) WHERE id = ?').run(ok ? 'aprobado' : 'rechazado', opt(fd, 'review_note', 300), ok ? payer : null, ok && fd.has('share') ? shareOf(fd) : null, id);
    const c = b.contract_id ? (db().prepare('SELECT tenant_id FROM g_contracts WHERE id = ? AND business_id = ?').get(b.contract_id, biz.id) as { tenant_id: number | null } | undefined) : undefined;
    logMsg(biz.id, { person: c?.tenant_id ?? null, contract: b.contract_id, kind: 'gasto', text: `${ok ? 'Aprobado' : 'Rechazado'}: ${BILLS.find((x) => x.id === b.kind)?.label ?? b.kind} de ${b.unit}${b.amount ? ` por $ ${Math.round(b.amount).toLocaleString('es-AR')}` : ''}.${t(fd, 'review_note', 300) ? ` ${t(fd, 'review_note', 300)}` : ''}` });
  }
  revalidatePath('/gestion', 'layout');
  redirect(withOk(back(fd, '/gestion/impuestos?f=aprobar'), ok ? 'aprobado' : 'rechazado'));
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
  const own = contract && db().prepare('SELECT 1 FROM g_contracts WHERE id = ? AND business_id = ?').get(contract, biz.id) ? contract : null;
  // Si el mensaje es sobre un contrato y no trae link, sumamos el del inquilino para que vea a qué se refiere.
  let msg = text;
  if (own && !/https?:\/\//.test(text)) {
    const pt = portalFor(biz.id, own);
    if (pt && pt.person_id === p!.id) msg += `\n${portalUrl(pt.token)}`;
  }
  logMsg(biz.id, { person: p!.id, contract: own, kind: t(fd, 'kind', 30) || 'libre', text: msg });
  redirect(waLink(p!.whatsapp, msg));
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

// ——— Link del inquilino ———
/**
 * Desde el panel de Negocios, al alquilar un aviso: elige a quién de las consultas se lo alquiló, arma la propiedad,
 * el inquilino y un contrato "por completar" enlazados al aviso, y le manda por WhatsApp el link para sus datos y su garante.
 */
export async function matchTenant(fd: FormData) {
  const { biz } = await requireGestion();
  const listing = Number(fd.get('listing'));
  const unit = unitFromListing(biz.id, listing);
  const tenant = personFromLead(biz.id, Number(fd.get('lead')));
  if (!unit || !tenant) redirect('/panel');
  const l = db().prepare('SELECT price, currency, op FROM listings WHERE id = ?').get(listing) as { price: number; currency: string; op: string };
  // Si ya hay un contrato por completar para esta propiedad, se reusa (por si toca el botón dos veces).
  let cid = (db().prepare("SELECT id FROM g_contracts WHERE business_id = ? AND unit_id = ? AND status = 'borrador'").get(biz.id, unit) as { id: number } | undefined)?.id;
  const start = addMonths(today().slice(0, 8) + '01', 1);
  if (cid) db().prepare('UPDATE g_contracts SET tenant_id = ? WHERE id = ?').run(tenant, cid);
  else {
    cid = Number(db().prepare(
      "INSERT INTO g_contracts (business_id, unit_id, tenant_id, start, end, rent, currency, status, notes, created_at) VALUES (?,?,?,?,?,?,?, 'borrador', ?, ?)",
    ).run(biz.id, unit, tenant, start, addDays(addMonths(start, 36), -1), Math.round(l.price) || 1, l.currency === 'USD' ? 'USD' : 'ARS', 'Armado desde el aviso alquilado: revisá fechas, monto y ajuste.', now()).lastInsertRowid);
  }
  db().prepare("UPDATE leads SET status = 'respondida' WHERE id = ? AND business_id = ?").run(Number(fd.get('lead')), biz.id);
  revalidatePath('/gestion', 'layout');
  goSendLink(biz, cid);
}

/** Manda (o vuelve a mandar) el link del inquilino de un contrato. */
export async function sendPortalLink(fd: FormData) {
  const { biz } = await requireGestion();
  goSendLink(biz, Number(fd.get('id')));
}

function goSendLink(biz: { id: number; name: string }, cid: number) {
  const p = portalFor(biz.id, cid);
  if (!p) redirect('/gestion/contratos');
  const c = db().prepare('SELECT c.tenant_id, u.name unit FROM g_contracts c JOIN g_units u ON u.id = c.unit_id WHERE c.id = ?').get(cid) as { tenant_id: number | null; unit: string };
  const tenant = c.tenant_id ? (db().prepare('SELECT id, name, whatsapp, email FROM g_people WHERE id = ?').get(c.tenant_id) as { id: number; name: string; whatsapp: string | null; email: string | null }) : null;
  const text = inviteText({ tenant: tenant?.name, biz: biz.name, unit: c.unit, token: p!.token, filled: !!p!.filled_at });
  if (tenant?.whatsapp) {
    logMsg(biz.id, { person: tenant.id, contract: cid, kind: 'link', text });
    redirect(waLink(tenant.whatsapp, text));
  }
  if (tenant?.email) {
    sendLater(tenant.email, `${biz.name}: completá tus datos para el alquiler`, { title: `Tu alquiler de ${c.unit}`, intro: text.replace(/https?:\S+/, '').trim(), button: { label: p!.filled_at ? 'Ver mi alquiler' : 'Completar mis datos', url: portalUrl(p!.token) } }, 'gestion-link', `${p!.token}-${Date.now()}`);
    logMsg(biz.id, { person: tenant.id, contract: cid, kind: 'link', text: `Por mail a ${tenant.email}: ${text}` });
    redirect(`/gestion/contratos/${cid}?ok=link-mail#inquilino`);
  }
  redirect(`/gestion/contratos/${cid}?ok=link-copiar#inquilino`);
}

// ——— Marca y cobro para la app del inquilino ———
export async function saveGestionLogo(fd: FormData) {
  const { biz } = await requireBusiness('/gestion/alta');
  const file = fd.get('logo');
  if (fd.get('quitar')) db().prepare('UPDATE businesses SET logo = NULL WHERE id = ?').run(biz.id);
  else if (file instanceof File && file.size && file.size < 20e6) {
    try {
      const url = await savePhoto(biz.id, Buffer.from(await file.arrayBuffer()));
      db().prepare('UPDATE businesses SET logo = ? WHERE id = ?').run(url, biz.id);
    } catch {
      redirect('/gestion/activar?ok=logo-mal#marca');
    }
  }
  revalidatePath('/gestion', 'layout');
  redirect('/gestion/activar?ok=logo#marca');
}

/** Datos para que el inquilino pague: transferencia y, si quiere, Mercado Pago con la cuenta de la inmobiliaria. */
export async function saveGestionCobro(fd: FormData) {
  const { biz } = await requireBusiness('/gestion/alta');
  const cur = gconf(biz);
  const tok = t(fd, 'mp_token', 200);
  const next = {
    ...cur,
    alias: opt(fd, 'alias', 60) ?? undefined, cbu: opt(fd, 'cbu', 30) ?? undefined, titular: opt(fd, 'titular', 100) ?? undefined, banco: opt(fd, 'banco', 60) ?? undefined,
    mp_token: fd.get('mp_quitar') ? undefined : tok || cur.mp_token,
    mp_on: !!fd.get('mp_on'),
  };
  let ok = 'cobro';
  if (tok) {
    try { await gmpWhoAmI(tok); } catch { ok = 'mp-mal'; next.mp_token = cur.mp_token; }
  }
  if (!next.mp_token) next.mp_on = false;
  db().prepare('UPDATE businesses SET gestion_conf = ? WHERE id = ?').run(JSON.stringify(next), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/activar?ok=${ok}#cobro`);
}

// ——— Alquileres temporarios: reservas ———
export async function saveBooking(fd: FormData) {
  const { biz } = await requireGestion();
  const id = Number(fd.get('id')) || 0;
  const unit = Number(fd.get('unit_id'));
  const start = t(fd, 'start', 10), end = t(fd, 'end', 10);
  const guest = t(fd, 'guest', 120);
  const mes = /^\d{4}-\d{2}$/.test(t(fd, 'mes', 7)) ? t(fd, 'mes', 7) : start.slice(0, 7);
  const base = `/gestion/temporarios?mes=${mes}`;
  if (!db().prepare('SELECT 1 FROM g_units WHERE id = ? AND business_id = ?').get(unit, biz.id)) redirect(`${base}&ok=falta-propiedad#reserva`);
  if (!guest || !isDate(start) || !isDate(end) || end <= start) redirect(`${base}&ok=faltan-datos${id ? `&editar=${id}` : ''}#reserva`);
  // Se cruza con otra reserva de la misma propiedad (el día de salida puede ser el de entrada de la siguiente).
  const clash = db().prepare("SELECT guest, start, end FROM g_bookings WHERE unit_id = ? AND id != ? AND status != 'cancelada' AND start < ? AND end > ?").get(unit, id, end, start) as { guest: string } | undefined;
  const keep = `&unit=${unit}&g=${encodeURIComponent(guest)}&s=${start}&e=${end}&wa=${encodeURIComponent(t(fd, 'guest_wa', 30))}&n=${Number(fd.get('guests')) || 1}&tot=${Math.round(num(fd, 'amount'))}&pg=${Math.round(num(fd, 'paid'))}&ch=${t(fd, 'channel', 20)}`;
  if (clash) redirect(`${base}&ok=ocupado&con=${encodeURIComponent(clash.guest)}${id ? `&editar=${id}` : keep}#reserva`);
  const v = [unit, guest, opt(fd, 'guest_wa', 30), Math.max(1, Math.min(50, Number(fd.get('guests')) || 1)), start, end, Math.round(num(fd, 'amount')), pick(CURRENCIES, t(fd, 'currency'), 'ARS'), Math.round(num(fd, 'paid')), pick(CHANNELS, t(fd, 'channel'), 'directo'), opt(fd, 'notes', 500)];
  if (id) db().prepare('UPDATE g_bookings SET unit_id=?, guest=?, guest_wa=?, guests=?, start=?, end=?, amount=?, currency=?, paid=?, channel=?, notes=? WHERE id = ? AND business_id = ?').run(...v, id, biz.id);
  else db().prepare('INSERT INTO g_bookings (unit_id, guest, guest_wa, guests, start, end, amount, currency, paid, channel, notes, business_id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)').run(...v, biz.id, now());
  revalidatePath('/gestion', 'layout');
  redirect(`${base}&ok=reserva`);
}

export async function deleteBooking(fd: FormData) {
  const { biz } = await requireGestion();
  db().prepare('DELETE FROM g_bookings WHERE id = ? AND business_id = ?').run(Number(fd.get('id')), biz.id);
  revalidatePath('/gestion', 'layout');
  redirect(`/gestion/temporarios?mes=${t(fd, 'mes', 7)}&ok=borrada`);
}

// ——— Reportes del mes ———
export async function sendReportMail(fd: FormData) {
  const { biz } = await requireGestion();
  const period = /^\d{4}-\d{2}$/.test(t(fd, 'mes', 7)) ? t(fd, 'mes', 7) : today().slice(0, 7);
  const kind = t(fd, 'kind') === 'propietario' ? 'propietario' : 'inquilino';
  const p = db().prepare('SELECT * FROM g_people WHERE id = ? AND business_id = ?').get(Number(fd.get('person')), biz.id) as GPerson | undefined;
  const ok = p ? await mailReport(biz, kind, p, period) : false;
  redirect(`/gestion/reportes?mes=${period}&ok=${ok ? 'mail' : 'mail-mal'}`);
}

export async function saveReportAuto(fd: FormData) {
  const { biz } = await requireGestion();
  const conf = gconf(biz);
  db().prepare('UPDATE businesses SET gestion_conf = ? WHERE id = ?').run(JSON.stringify({ ...conf, rep_auto: !!fd.get('rep_auto'), rep_day: Math.max(1, Math.min(28, Number(fd.get('rep_day')) || 5)) }), biz.id);
  redirect(`/gestion/reportes?mes=${t(fd, 'mes', 7)}&ok=auto`);
}
