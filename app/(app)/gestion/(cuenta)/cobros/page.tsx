import Link from 'next/link';
import { db } from '@/lib/server/db';
import { ensureRents, rentState, requireGestion } from '@/lib/server/gestion';
import { payRent, unpayRent } from '@/lib/server/actions/gestion';
import { StatePill, WaButton } from '@/components/gestion/Wa';
import { TEMPLATES, addMonths, fmtDate, fmtPeriod, money, thisPeriod, today } from '@/lib/gestion';

export const metadata = { title: 'Cobros del alquiler' };

type Row = { id: number; contract_id: number; period: string; amount: number; paid: number; due: string; status: string; method: string | null; paid_at: number | null; currency: string; unit: string; tenant_id: number | null; tenant: string | null; wa: string | null };

export default async function Cobros({ searchParams }: { searchParams: Promise<{ p?: string; f?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  ensureRents(biz.id);
  const per = /^\d{4}-\d{2}$/.test(sp.p ?? '') ? sp.p! : thisPeriod();
  const d = today();
  const all = db().prepare(
    `SELECT r.id, r.contract_id, r.period, r.amount, r.paid, r.due, r.status, r.method, r.paid_at, c.currency, u.name unit, p.id tenant_id, p.name tenant, p.whatsapp wa
     FROM g_rents r JOIN g_contracts c ON c.id = r.contract_id JOIN g_units u ON u.id = c.unit_id LEFT JOIN g_people p ON p.id = c.tenant_id
     WHERE r.business_id = ? AND (r.period = ? OR (? = 'deudas' AND r.status != 'pagado' AND r.due < ?)) ORDER BY r.due, u.name COLLATE NOCASE`,
  ).all(biz.id, sp.f === 'deudas' ? '' : per, sp.f ?? '', d) as unknown as Row[];
  const ars = all.filter((r) => r.currency === 'ARS');
  const tot = ars.reduce((a, r) => a + r.amount, 0);
  const paid = ars.reduce((a, r) => a + (r.status === 'pagado' ? r.amount : r.paid), 0);
  const usd = all.filter((r) => r.currency === 'USD');
  const prev = addMonths(per + '-01', -1).slice(0, 7);
  const next = addMonths(per + '-01', 1).slice(0, 7);
  const back = sp.f === 'deudas' ? '/gestion/cobros?f=deudas' : `/gestion/cobros?p=${per}`;
  const tpl = (id: string) => TEMPLATES.find((t) => t.id === id)!.text;
  return (
    <>
      <div className="ap-head"><div><h1>Cobros del alquiler</h1><p>Quién pagó y quién no, mes a mes. Anotá cada cobro y mandá el recordatorio en un toque.</p></div></div>
      {sp.ok === 'cobrado' && <div className="okmsg" role="status">Cobro anotado.</div>}
      {sp.ok === 'sin-whatsapp' && <div className="err" role="alert">Esa persona no tiene WhatsApp cargado.</div>}
      <div className="row sb">
        <nav className="gtabs" aria-label="Mes">
          <Link href={`/gestion/cobros?p=${prev}`}>←</Link>
          <Link href={`/gestion/cobros?p=${per}`} aria-current={sp.f !== 'deudas' ? 'page' : undefined}>{fmtPeriod(per)}</Link>
          <Link href={`/gestion/cobros?p=${next}`}>→</Link>
        </nav>
        <nav className="gtabs"><Link href="/gestion/cobros?f=deudas" aria-current={sp.f === 'deudas' ? 'page' : undefined}>Todo lo vencido</Link></nav>
      </div>
      <div className="kpis">
        <div className="kpi"><span className="k">A cobrar</span><span className="n">{money(tot)}</span><span className="small muted">{ars.length} cuotas en pesos{usd.length ? ` + ${usd.length} en dólares` : ''}</span></div>
        <div className="kpi"><span className="k">Cobrado</span><span className="n" style={{ color: 'var(--green)' }}>{money(paid)}</span><span className="small muted">{tot ? Math.round((paid / tot) * 100) : 0}% del total</span></div>
        <div className="kpi"><span className="k">Falta cobrar</span><span className="n" style={tot - paid > 0 ? { color: 'var(--sun-d)' } : undefined}>{money(tot - paid)}</span><span className="small muted">{all.filter((r) => rentState(r) === 'vencido').length} vencidas</span></div>
      </div>
      <section className="card">
        {!all.length ? <div className="empty"><strong>No hay cuotas {sp.f === 'deudas' ? 'vencidas' : 'este mes'}</strong><span>Las cuotas salen solas de los contratos vigentes.</span></div> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Propiedad</th><th>Inquilino</th>{sp.f === 'deudas' && <th>Mes</th>}<th className="num">Monto</th><th>Vence</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {all.map((r) => {
                  const s = rentState(r);
                  const ctx = { tenant: r.tenant?.split(' ')[0] ?? '', unit: r.unit, biz: biz.name, period: fmtPeriod(r.period).toLowerCase(), amount: money(r.amount - r.paid, r.currency), due: fmtDate(r.due) };
                  return (
                    <tr key={r.id}>
                      <td><Link href={`/gestion/contratos/${r.contract_id}`}><b>{r.unit}</b></Link></td>
                      <td>{r.tenant ?? <span className="muted">—</span>}</td>
                      {sp.f === 'deudas' && <td>{fmtPeriod(r.period)}</td>}
                      <td className="num">{money(r.amount, r.currency)}{r.status === 'parcial' && <div className="small muted">pagó {money(r.paid, r.currency)}</div>}</td>
                      <td>{fmtDate(r.due)}</td>
                      <td><StatePill s={r.status === 'parcial' && s !== 'vencido' ? 'parcial' : s} />{r.status === 'pagado' && r.method && <div className="small muted">{r.method}</div>}</td>
                      <td>
                        <div className="ginline">
                          {r.status !== 'pagado' ? (
                            <>
                              <WaButton person={r.tenant_id} phone={r.wa} contract={r.contract_id} kind={s === 'vencido' ? 'vencido' : 'recordatorio'} back={back} label={s === 'vencido' ? 'Reclamar' : 'Recordar'} text={tpl(s === 'vencido' ? 'vencido' : 'recordatorio')(ctx)} />
                              <form action={payRent}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><button className="btn btn-primary sm">Cobrado</button></form>
                            </>
                          ) : (
                            <form action={unpayRent}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} /><button className="btn btn-line sm">Deshacer</button></form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="small muted">Para anotar un pago parcial o el medio de pago, entrá al contrato.</p>
    </>
  );
}
