'use server';
// Lo que hace el inquilino desde su link privado. Sin cuenta: el token del link es la llave.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, now } from '../db';
import { logMsg, saveGFile } from '../gestion';
import { BILLS, catOf, isDate } from '@/lib/gestion';
import { loadPortal, portalPath } from '../portal';
import { sendLater } from '../mail';
import { rentCheckoutUrl } from '../gestion-mp';

const t = (fd: FormData, k: string, max = 120) => String(fd.get(k) ?? '').trim().slice(0, max);
const opt = (fd: FormData, k: string, max = 120) => t(fd, k, max) || null;

/** El inquilino completa sus datos y, si quiere, los de hasta dos garantes. */
export async function submitTenantData(fd: FormData) {
  const token = t(fd, 'token', 60);
  const P = loadPortal(token);
  if (!P) redirect('/');
  const { p, biz, c, unit } = P!;
  const name = t(fd, 'name', 120);
  if (name.length < 3 || !t(fd, 'doc', 20)) redirect(`${portalPath(token)}?ok=faltan#datos`);
  const v = [name, opt(fd, 'doc', 20), opt(fd, 'cuit', 20), opt(fd, 'whatsapp', 30), opt(fd, 'email', 120), opt(fd, 'address', 200)];
  let tenant = c.tenant_id;
  if (tenant) db().prepare('UPDATE g_people SET name=?, doc=?, cuit=?, whatsapp=COALESCE(?, whatsapp), email=COALESCE(?, email), address=? WHERE id = ? AND business_id = ?').run(...v, tenant, biz.id);
  else {
    tenant = Number(db().prepare("INSERT INTO g_people (business_id, role, name, doc, cuit, whatsapp, email, address, created_at) VALUES (?, 'inquilino', ?,?,?,?,?,?,?)").run(biz.id, ...v, now()).lastInsertRowid);
    db().prepare('UPDATE g_contracts SET tenant_id = ? WHERE id = ?').run(tenant, c.id);
    db().prepare('UPDATE g_portal SET person_id = ? WHERE token = ?').run(tenant, token);
  }
  // Garantes que cargó el inquilino: se actualizan los suyos; los que cargó la inmobiliaria no se tocan.
  const own: number[] = JSON.parse(p.own_guarantors || '[]');
  const next: number[] = [];
  for (const i of [1, 2]) {
    const gname = t(fd, `g${i}_name`, 120);
    const gv = [gname, opt(fd, `g${i}_doc`, 20), opt(fd, `g${i}_whatsapp`, 30), opt(fd, `g${i}_email`, 120), opt(fd, `g${i}_address`, 200), opt(fd, `g${i}_notes`, 300)];
    const prev = own[i - 1];
    if (gname.length >= 3) {
      if (prev && db().prepare('SELECT 1 FROM g_people WHERE id = ? AND business_id = ?').get(prev, biz.id)) {
        db().prepare('UPDATE g_people SET name=?, doc=?, whatsapp=?, email=?, address=?, notes=? WHERE id = ?').run(...gv, prev);
        next.push(prev);
      } else next.push(Number(db().prepare("INSERT INTO g_people (business_id, role, name, doc, whatsapp, email, address, notes, created_at) VALUES (?, 'garante', ?,?,?,?,?,?,?)").run(biz.id, ...gv, now()).lastInsertRowid));
    } else if (prev) db().prepare("DELETE FROM g_people WHERE id = ? AND business_id = ? AND role = 'garante' AND NOT EXISTS (SELECT 1 FROM g_contracts gc, json_each(gc.guarantors) j WHERE gc.business_id = ? AND gc.id != ? AND j.value = ?)").run(prev, biz.id, biz.id, c.id, prev);
  }
  const current: number[] = JSON.parse(c.guarantors || '[]');
  const merged = [...current.filter((g) => !own.includes(g)), ...next];
  db().prepare('UPDATE g_contracts SET guarantors = ? WHERE id = ?').run(JSON.stringify(merged), c.id);
  const first = !p.filled_at;
  db().prepare('UPDATE g_portal SET filled_at = ?, own_guarantors = ? WHERE token = ?').run(now(), JSON.stringify(next), token);
  const note = `${name} ${first ? 'completó' : 'actualizó'} sus datos${next.length ? ` y ${next.length === 1 ? 'un garante' : `${next.length} garantes`}` : ''} para ${unit.name}.`;
  logMsg(biz.id, { person: tenant, contract: c.id, kind: 'datos', text: note });
  if (first && biz.email) sendLater(biz.email, `inmoya Gestión: ${note}`, { title: 'El inquilino completó sus datos', intro: note, button: { label: 'Ver el contrato', url: `${process.env.SITE_URL || 'https://inmoya.com.ar'}/gestion/contratos/${c.id}` }, audience: 'negocio' }, 'gestion-datos', `${token}-datos`);
  revalidatePath('/gestion', 'layout');
  redirect(`${portalPath(token)}?ok=${first ? 'gracias' : 'guardado'}`);
}

/** "Ya pagué": el inquilino avisa que transfirió una cuota. La inmobiliaria lo ve y lo marca como cobrado. */
export async function tenantNotifyPaid(fd: FormData) {
  const token = t(fd, 'token', 60);
  const P = loadPortal(token);
  if (!P) redirect('/');
  const r = db().prepare("SELECT id, period FROM g_rents WHERE id = ? AND contract_id = ? AND status != 'pagado'").get(Number(fd.get('rent')), P!.c.id) as { id: number; period: string } | undefined;
  if (r) {
    db().prepare('UPDATE g_rents SET notified_at = ?, note = COALESCE(?, note) WHERE id = ?').run(now(), opt(fd, 'note', 300), r.id);
    logMsg(P!.biz.id, { person: P!.c.tenant_id, contract: P!.c.id, kind: 'aviso-pago', text: `${P!.tenant?.name ?? 'El inquilino'} avisó que pagó el alquiler de ${r.period} de ${P!.unit.name}.${t(fd, 'note', 300) ? ` Nota: ${t(fd, 'note', 300)}` : ''}` });
    revalidatePath('/gestion', 'layout');
  }
  redirect(`${portalPath(token)}?ok=avisado#cuotas`);
}

/** Pagar una cuota con Mercado Pago (a la cuenta de la inmobiliaria). */
export async function tenantPayMP(fd: FormData) {
  const token = t(fd, 'token', 60);
  const P = loadPortal(token);
  if (!P) redirect('/');
  let url = '';
  try {
    url = await rentCheckoutUrl(P!.biz.id, token, Number(fd.get('rent')));
  } catch {
    redirect(`${portalPath(token)}?ok=mp-error#cuotas`);
  }
  redirect(url);
}

const num = (fd: FormData, k: string) => {
  const n = Number(String(fd.get(k) ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** El inquilino carga un gasto (un servicio que pagó, una reparación…): queda para que la inmobiliaria lo apruebe. */
export async function tenantAddBill(fd: FormData) {
  const token = t(fd, 'token', 60);
  const P = loadPortal(token);
  if (!P) redirect('/');
  const { biz, c, unit, tenant } = P!;
  const kind = BILLS.some((b) => b.id === t(fd, 'kind')) ? t(fd, 'kind') : 'otro';
  const date = isDate(t(fd, 'date', 10)) ? t(fd, 'date', 10) : null;
  const paid = fd.get('paid') === 'on';
  // Quién lo tiene que pagar, según el inquilino: él mismo, o el dueño (le corresponde un reintegro). La inmobiliaria lo puede cambiar al aprobar.
  const payer = t(fd, 'payer') === 'propietario' ? 'propietario' : 'inquilino';
  const amount = Math.round(num(fd, 'amount'));
  if (!amount && !(fd.get('receipt') instanceof File && (fd.get('receipt') as File).size)) redirect(`${portalPath(token)}?ok=gasto-falta#gastos`);
  const id = Number(db().prepare(
    `INSERT INTO g_bills (business_id, unit_id, contract_id, kind, category, period, amount, due, payer, status, paid_at, note, source, approval, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'inquilino', 'pendiente', ?)`,
  ).run(biz.id, unit.id, c.id, kind, catOf(kind), date?.slice(0, 7) ?? null, amount, date, payer, paid ? 'pagado' : 'pendiente', paid ? now() : null, opt(fd, 'note', 300), now()).lastInsertRowid);
  const file = fd.get('receipt');
  if (file instanceof File && file.size) {
    try {
      db().prepare('UPDATE g_bills SET receipt = ? WHERE id = ?').run(await saveGFile(biz.id, 'gasto', file), id);
    } catch {
      redirect(`${portalPath(token)}?ok=archivo-mal#gastos`);
    }
  }
  const label = BILLS.find((b) => b.id === kind)?.label ?? kind;
  const note = `${tenant?.name ?? 'El inquilino'} cargó un gasto para aprobar: ${label} de ${unit.name}${amount ? ` por $ ${amount.toLocaleString('es-AR')}` : ''}.`;
  logMsg(biz.id, { person: c.tenant_id, contract: c.id, kind: 'gasto', text: note });
  if (biz.email) sendLater(biz.email, `inmoya Gestión: ${note}`, { title: 'Un inquilino cargó un gasto', intro: note, button: { label: 'Revisarlo', url: `${process.env.SITE_URL || 'https://inmoya.com.ar'}/gestion/impuestos?f=aprobar` }, audience: 'negocio' }, 'gestion-gasto', `gasto-${id}`);
  revalidatePath('/gestion', 'layout');
  redirect(`${portalPath(token)}?ok=gasto#gastos`);
}

/** El inquilino sube el comprobante de un impuesto o servicio que le toca pagar: queda pagado, para que la inmobiliaria lo confirme. */
export async function tenantPayBill(fd: FormData) {
  const token = t(fd, 'token', 60);
  const P = loadPortal(token);
  if (!P) redirect('/');
  const { biz, unit, c, tenant } = P!;
  const b = db().prepare("SELECT id, kind FROM g_bills WHERE id = ? AND business_id = ? AND unit_id = ? AND status = 'pendiente' AND approval != 'rechazado'").get(Number(fd.get('bill')), biz.id, unit.id) as { id: number; kind: string } | undefined;
  if (b) {
    let rel: string | null = null;
    const file = fd.get('receipt');
    if (file instanceof File && file.size) {
      try { rel = await saveGFile(biz.id, 'boleta', file); } catch { redirect(`${portalPath(token)}?ok=archivo-mal#gastos`); }
    }
    db().prepare("UPDATE g_bills SET status = 'pagado', paid_at = ?, receipt = COALESCE(?, receipt), approval = 'pendiente', source = 'inquilino', contract_id = COALESCE(contract_id, ?) WHERE id = ?").run(now(), rel, c.id, b.id);
    logMsg(biz.id, { person: c.tenant_id, contract: c.id, kind: 'gasto', text: `${tenant?.name ?? 'El inquilino'} avisó que pagó ${BILLS.find((x) => x.id === b.kind)?.label ?? b.kind} de ${unit.name}${rel ? ' y subió el comprobante' : ''}.` });
    revalidatePath('/gestion', 'layout');
  }
  redirect(`${portalPath(token)}?ok=boleta#gastos`);
}
