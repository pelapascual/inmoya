import Link from 'next/link';
import { db } from '@/lib/server/db';
import { contractsOf, ensureRents, requireGestion } from '@/lib/server/gestion';
import { payRent } from '@/lib/server/actions/gestion';
import { WaButton } from '@/components/gestion/Wa';
import { suggestFor } from '@/lib/server/indices';
import { TEMPLATES, addDays, billLabel, daysBetween, fmtDate, fmtPeriod, billPart, indexShort, money, nextAdjust, payerText, thisPeriod, today } from '@/lib/gestion';

export const metadata = { title: 'Tablero' };

type RentRow = { id: number; contract_id: number; period: string; amount: number; paid: number; due: string; status: string; currency: string; unit: string; tenant_id: number | null; tenant: string | null; wa: string | null };
type BillRow = { id: number; kind: string; amount: number; due: string; payer: string; share: number; unit: string; tenant_id: number | null; tenant: string | null; wa: string | null };
const tpl = (id: string) => TEMPLATES.find((t) => t.id === id)!.text;

export default async function Tablero({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const { biz, st } = await requireGestion();
  ensureRents(biz.id);
  const d = today();
  const per = thisPeriod();
  const n = db().prepare('SELECT (SELECT COUNT(*) FROM g_units WHERE business_id = ?) units, (SELECT COUNT(*) FROM g_people WHERE business_id = ?) people').get(biz.id, biz.id) as { units: number; people: number };
  const contracts = contractsOf(biz.id, "c.status = 'vigente'");
  const month = db().prepare(
    `SELECT COALESCE(SUM(r.amount),0) due, COALESCE(SUM(r.paid),0) paid, COUNT(*) n, SUM(r.status = 'pagado') ok FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id
     WHERE r.business_id = ? AND r.period = ? AND c.currency = 'ARS'`,
  ).get(biz.id, per) as { due: number; paid: number; n: number; ok: number | null };
  const rents = db().prepare(
    `SELECT r.id, r.contract_id, r.period, r.amount, r.paid, r.due, r.status, c.currency, u.name unit, p.id tenant_id, p.name tenant, p.whatsapp wa
     FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE r.business_id = ? AND r.status != 'pagado' AND c.status = 'vigente' AND r.due <= ? ORDER BY r.due`,
  ).all(biz.id, addDays(d, 7)) as unknown as RentRow[];
  const late = rents.filter((r) => r.due < d);
  const soon = rents.filter((r) => r.due >= d);
  const debt = late.filter((r) => r.currency === 'ARS').reduce((a, r) => a + r.amount - r.paid, 0);
  const bills = db().prepare(
    `SELECT b.id, b.kind, b.amount, b.due, b.payer, b.share, u.name unit, p.id tenant_id, p.name tenant, p.whatsapp wa FROM g_bills b JOIN g_units u ON u.id = b.unit_id
     LEFT JOIN g_contracts c ON c.id = (SELECT id FROM g_contracts WHERE unit_id = u.id AND status = 'vigente' ORDER BY start DESC LIMIT 1) LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE b.business_id = ? AND b.status = 'pendiente' AND b.approval = 'aprobado' AND b.due IS NOT NULL AND b.due <= ? ORDER BY b.due`,
  ).all(biz.id, addDays(d, 7)) as unknown as BillRow[];
  const adjust = contracts.map((c) => ({ c, next: nextAdjust(c) })).filter((x) => x.next && x.next <= addDays(d, 30)).sort((a, b) => a.next!.localeCompare(b.next!)).map((x) => ({ ...x, sug: suggestFor(x.c, x.next!) }));
  const ending = contracts.filter((c) => c.end <= addDays(d, 90)).sort((a, b) => a.end.localeCompare(b.end));
  const told = db().prepare(
    `SELECT r.id, r.contract_id, r.period, r.amount, r.paid, r.notified_at, r.note, c.currency, u.name unit, p.name tenant FROM g_rents r
     JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE r.business_id = ? AND r.status != 'pagado' AND r.notified_at IS NOT NULL ORDER BY r.notified_at`,
  ).all(biz.id) as { id: number; contract_id: number; period: string; amount: number; paid: number; notified_at: number; note: string | null; currency: string; unit: string; tenant: string | null }[];
  const drafts = db().prepare(
    `SELECT c.id, u.name unit, p.name tenant, g.filled_at FROM g_contracts c JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people p ON p.id = c.tenant_id
     LEFT JOIN g_portal g ON g.contract_id = c.id WHERE c.business_id = ? AND c.status = 'borrador' ORDER BY c.created_at DESC`,
  ).all(biz.id) as { id: number; unit: string; tenant: string | null; filled_at: number | null }[];
  const moves = db().prepare(
    `SELECT b.id, b.guest, b.start, b.end, b.amount, b.paid, b.currency, u.name unit FROM g_bookings b JOIN g_units u ON u.id = b.unit_id
     WHERE b.business_id = ? AND b.status != 'cancelada' AND (b.start BETWEEN ? AND ? OR b.end BETWEEN ? AND ?) ORDER BY MIN(b.start, b.end)`,
  ).all(biz.id, d, addDays(d, 1), d, addDays(d, 1)) as { id: number; guest: string; start: string; end: string; amount: number; paid: number; currency: string; unit: string }[];
  const toReview = db().prepare(
    `SELECT b.id, b.kind, b.amount, u.name unit, p.name tenant FROM g_bills b JOIN g_units u ON u.id = b.unit_id
     LEFT JOIN g_contracts c ON c.id = b.contract_id LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE b.business_id = ? AND b.approval = 'pendiente' ORDER BY b.created_at`,
  ).all(biz.id) as { id: number; kind: string; amount: number; unit: string; tenant: string | null }[];
  const toldIds = new Set(told.map((r) => r.id));
  const todo = toReview.length + moves.length + told.length + drafts.length + late.filter((r) => !toldIds.has(r.id)).length + soon.filter((r) => !toldIds.has(r.id)).length + bills.length + adjust.length + ending.length;
  const ctx = (r: { tenant: string | null; unit: string }) => ({ tenant: r.tenant?.split(' ')[0] ?? '', unit: r.unit, biz: biz.name });

  return (
    <>
      <div className="ap-head">
        <div><h1>Tablero</h1><p>Lo que tenés que mirar hoy, {new Date(d + 'T12:00:00Z').toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}.</p></div>
        <div className="row"><Link href="/gestion/contratos/nuevo" className="btn btn-primary">Nuevo contrato</Link></div>
      </div>
      {sp.ok === 'bienvenida' && <div className="okmsg" role="status">¡Bienvenido a inmoya Gestión! Tenés {st.daysLeft} días gratis para probarlo con todo.</div>}

      {!n.units && (
        <section className="card">
          <h2>Empezá en 3 pasos</h2>
          <div className="gtodo">
            <div><div className="what"><span className="ic g">1</span><div><b>Cargá una propiedad</b><span>La casa, depto, oficina o local que administrás, con su dueño.</span></div></div><Link className="btn btn-primary sm" href="/gestion/propiedades?nueva=1">Cargar propiedad</Link></div>
            <div><div className="what"><span className="ic">2</span><div><b>Cargá el contrato</b><span>Inquilino, fechas, alquiler, índice de ajuste y el PDF firmado.</span></div></div><Link className="btn btn-line sm" href="/gestion/contratos/nuevo">Cargar contrato</Link></div>
            <div><div className="what"><span className="ic">3</span><div><b>Listo</b><span>Te armamos las cuotas de cada mes y te avisamos qué vence, qué aumenta y qué termina.</span></div></div></div>
          </div>
        </section>
      )}

      <div className="kpis">
        <div className="kpi"><span className="k">Propiedades administradas</span><span className="n">{n.units}</span><span className="small muted">{contracts.length} con contrato vigente</span></div>
        <div className="kpi"><span className="k">Cobrado en {fmtPeriod(per).toLowerCase()}</span><span className="n">{money(month.paid)}</span><span className="small muted">de {money(month.due)} · {month.ok ?? 0} de {month.n} cuotas</span></div>
        <div className="kpi"><span className="k">Alquileres vencidos</span><span className="n" style={late.length ? { color: 'var(--sun-d)' } : undefined}>{late.length}</span><span className="small muted">{late.length ? `${money(debt)} sin cobrar` : 'Todo al día'}</span></div>
        <div className="kpi"><span className="k">Aumentos en 30 días</span><span className="n">{adjust.length}</span><span className="small muted">{ending.length} contratos terminan en 90 días</span></div>
      </div>

      <section className="card">
        <div className="row sb"><h2>Para hacer</h2><span className="small muted">{todo ? `${todo} cosas` : ''}</span></div>
        {!todo && <p className="small muted" style={{ margin: 0 }}>{n.units ? 'Nada pendiente para esta semana. ¡Todo en orden!' : 'Cuando cargues tus contratos, acá vas a ver lo que vence, lo que aumenta y lo que termina.'}</p>}
        <div className="gtodo">
          {told.map((r) => (
            <div key={'t' + r.id}>
              <div className="what"><span className="ic g">✓</span><div><b>{r.tenant ?? 'El inquilino'} avisó que pagó {fmtPeriod(r.period).toLowerCase()}</b><span>{r.unit} · {money(r.amount - r.paid, r.currency)} · el {new Date(r.notified_at).toLocaleDateString('es-AR')}{r.note ? ` · ${r.note}` : ''}. Fijate que haya entrado.</span></div></div>
              <form action={payRent}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value="/gestion" /><button className="btn btn-primary sm">Confirmar cobrado</button></form>
            </div>
          ))}
          {toReview.map((b) => (
            <div key={'r' + b.id}>
              <div className="what"><span className="ic w">🧾</span><div><b>{b.tenant ?? 'El inquilino'} cargó un gasto para aprobar</b><span>{billLabel(b.kind)} · {b.unit}{b.amount ? ` · ${money(b.amount)}` : ''}</span></div></div>
              <Link className="btn btn-primary sm" href="/gestion/impuestos?f=aprobar">Revisar</Link>
            </div>
          ))}
          {moves.map((b) => {
            const inn = b.start === d || b.start === addDays(d, 1);
            const when = (inn ? b.start : b.end) === d ? 'hoy' : 'mañana';
            return (
              <div key={'m' + b.id}>
                <div className="what"><span className="ic w">{inn ? '🧳' : '🔑'}</span><div><b>{inn ? `Entra ${when}` : `Sale ${when}`}: {b.guest}</b><span>{b.unit}{inn && b.amount > b.paid ? ` · falta cobrar ${money(b.amount - b.paid, b.currency)}` : ''}</span></div></div>
                <Link className="btn btn-line sm" href={`/gestion/temporarios?mes=${b.start.slice(0, 7)}&editar=${b.id}#reserva`}>Ver</Link>
              </div>
            );
          })}
          {drafts.map((c) => (
            <div key={'d' + c.id}>
              <div className="what"><span className="ic w">✎</span><div><b>Contrato por completar: {c.unit}</b><span>{c.tenant ?? 'Sin inquilino'} · {c.filled_at ? 'ya cargó sus datos' : 'todavía no cargó sus datos'}. Revisá fechas y monto, y confirmalo.</span></div></div>
              <Link className="btn btn-line sm" href={`/gestion/contratos/${c.id}`}>Revisar</Link>
            </div>
          ))}
          {late.filter((r) => !toldIds.has(r.id)).map((r) => (
            <div key={'l' + r.id}>
              <div className="what"><span className="ic b">!</span><div><b>{r.tenant ?? 'Sin inquilino'} debe {fmtPeriod(r.period).toLowerCase()}</b><span>{r.unit} · {money(r.amount - r.paid, r.currency)} · venció hace {daysBetween(r.due, d)} días</span></div></div>
              <div className="ginline">
                <WaButton person={r.tenant_id} phone={r.wa} contract={r.contract_id} kind="vencido" back="/gestion" text={tpl('vencido')({ ...ctx(r), period: fmtPeriod(r.period).toLowerCase(), amount: money(r.amount - r.paid, r.currency), due: fmtDate(r.due) })} />
                <form action={payRent}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value="/gestion" /><button className="btn btn-line sm">Marcar cobrado</button></form>
              </div>
            </div>
          ))}
          {soon.filter((r) => !toldIds.has(r.id)).map((r) => (
            <div key={'s' + r.id}>
              <div className="what"><span className="ic w">$</span><div><b>Vence el alquiler de {r.tenant ?? r.unit}</b><span>{r.unit} · {money(r.amount, r.currency)} · {fmtDate(r.due)}</span></div></div>
              <div className="ginline">
                <WaButton person={r.tenant_id} phone={r.wa} contract={r.contract_id} kind="recordatorio" back="/gestion" label="Recordar" text={tpl('recordatorio')({ ...ctx(r), period: fmtPeriod(r.period).toLowerCase(), amount: money(r.amount, r.currency), due: fmtDate(r.due) })} />
                <form action={payRent}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value="/gestion" /><button className="btn btn-line sm">Marcar cobrado</button></form>
              </div>
            </div>
          ))}
          {bills.map((b) => (
            <div key={'b' + b.id}>
              <div className="what"><span className={`ic ${b.due < d ? 'b' : 'w'}`}>🧾</span><div><b>{billLabel(b.kind)} · {b.unit}</b><span>{b.amount ? money(b.amount) + ' · ' : ''}{b.due < d ? 'venció' : 'vence'} el {fmtDate(b.due)} · paga: {payerText(b)}</span></div></div>
              <div className="ginline">
                {billPart(b, 'inquilino') > 0 && <WaButton person={b.tenant_id} phone={b.wa} kind="boleta" back="/gestion" label="Recordar" text={tpl('boleta')({ ...ctx(b), bill: billLabel(b.kind).toLowerCase(), amount: b.amount ? money(billPart(b, 'inquilino')) : '', due: fmtDate(b.due) })} />}
                <Link className="btn btn-line sm" href="/gestion/impuestos">Ver</Link>
              </div>
            </div>
          ))}
          {adjust.map(({ c, next, sug }) => (
            <div key={'a' + c.id}>
              <div className="what"><span className="ic g">↗</span><div><b>Toca aumento: {c.unit_name}</b><span>{indexShort(c.index_kind)}{c.index_kind === 'fijo' ? ` ${c.index_pct}%` : sug ? ` +${sug.pct.toLocaleString('es-AR')}%${sug.partial ? ' (parcial)' : ''}` : ''} · desde el {fmtDate(next)} · hoy paga {money(c.rent, c.currency)}</span></div></div>
              <Link className="btn btn-line sm" href={`/gestion/contratos/${c.id}#ajuste`}>Calcular aumento</Link>
            </div>
          ))}
          {ending.map((c) => (
            <div key={'e' + c.id}>
              <div className="what"><span className="ic">⏳</span><div><b>{c.end < d ? 'Terminó' : 'Termina'} el contrato de {c.unit_name}</b><span>{c.tenant_name ?? 'Sin inquilino'} · {fmtDate(c.end)}</span></div></div>
              <div className="ginline">
                <WaButton person={c.tenant_id} phone={c.tenant_wa} contract={c.id} kind="fin" back="/gestion" label="Hablar de renovar" text={tpl('fin')({ tenant: c.tenant_name?.split(' ')[0] ?? '', unit: c.unit_name, biz: biz.name, end: fmtDate(c.end) })} />
                <Link className="btn btn-line sm" href={`/gestion/contratos/${c.id}`}>Ver</Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
