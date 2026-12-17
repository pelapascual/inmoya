import Link from 'next/link';
import { requireGestion } from '@/lib/server/gestion';
import { settlementsFor } from '@/lib/server/gestion-docs';
import { markSettlement, unmarkSettlement } from '@/lib/server/actions/gestion';
import { WaButton } from '@/components/gestion/Wa';
import { reportToken, reportUrl } from '@/lib/server/reports';
import { addMonths, fmtPeriod, money, today } from '@/lib/gestion';

export const metadata = { title: 'Liquidaciones a propietarios' };

export default async function Liquidaciones({ searchParams }: { searchParams: Promise<{ mes?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const cur = today().slice(0, 7);
  const period = /^\d{4}-\d{2}$/.test(sp.mes ?? '') ? sp.mes! : cur;
  const shift = (n: number) => addMonths(period + '-01', n).slice(0, 7);
  const list = settlementsFor(biz.id, period);
  const back = `/gestion/liquidaciones?mes=${period}`;
  const tot = list.reduce((a, s) => a + s.total, 0);
  return (
    <>
      <div className="ap-head">
        <div><h1>Liquidaciones</h1><p>Lo que cobraste de cada propietario en el mes, menos tu comisión y los gastos que paga él. Imprimila o mandásela por WhatsApp.</p></div>
      </div>
      {sp.ok === 'transferida' && <div className="okmsg" role="status">Listo, la marcamos como transferida.</div>}
      <nav className="row" aria-label="Mes" style={{ alignItems: 'center' }}>
        <Link href={`/gestion/liquidaciones?mes=${shift(-1)}`} className="btn btn-line sm">← {fmtPeriod(shift(-1))}</Link>
        <b style={{ fontSize: 18 }}>{fmtPeriod(period)}</b>
        {period < cur && <Link href={`/gestion/liquidaciones?mes=${shift(1)}`} className="btn btn-line sm">{fmtPeriod(shift(1))} →</Link>}
      </nav>
      {!list.length && <section className="card"><p className="small muted" style={{ margin: 0 }}>Todavía no hay propietarios con propiedades. Cargalos en <Link href="/gestion/personas">Inquilinos y dueños</Link> y asignalos a cada <Link href="/gestion/propiedades">propiedad</Link>.</p></section>}
      {list.length > 0 && (
        <section className="card">
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Propietario</th><th className="num">Cobrado</th><th className="num">Comisión</th><th className="num">Gastos</th><th className="num">A transferir</th><th>Estado</th><th></th></tr></thead>
              <tbody>
                {list.map((s) => {
                  const m = (n: number) => money(n, s.currency);
                  const text = `Hola ${s.owner.name.split(' ')[0]}, te paso la liquidación de ${fmtPeriod(period).toLowerCase()}:\n` +
                    s.lines.map((l) => `• ${l.label}: ${l.kind === 'gasto' ? '− ' : ''}${m(l.amount)}`).join('\n') +
                    (s.commission ? `\n• Comisión: − ${m(s.commission)}` : '') + `\nTotal a transferir: ${m(s.total)}.\nEl detalle: ${reportUrl(reportToken(biz.id, 'propietario', s.owner.id, period))}\n${biz.name}`;
                  return (
                    <tr key={s.owner.id}>
                      <td><Link href={`/gestion/personas/${s.owner.id}`}><b>{s.owner.name}</b></Link><div className="small muted">{s.lines.filter((l) => l.kind === 'alquiler').length} cobro(s)</div></td>
                      <td className="num">{m(s.income)}</td>
                      <td className="num">{s.commission ? `− ${m(s.commission)}` : '—'}</td>
                      <td className="num">{s.expenses ? `− ${m(s.expenses)}` : '—'}</td>
                      <td className="num"><b>{m(s.total)}</b></td>
                      <td>{s.saved?.status === 'transferida' ? <span className="pill">Transferida</span> : <span className="pill n">Pendiente</span>}</td>
                      <td>
                        <div className="ginline">
                          <Link href={`/gestion/imprimir/liquidacion?owner=${s.owner.id}&mes=${period}`} className="btn btn-line sm">Ver e imprimir</Link>
                          <WaButton person={s.owner.id} phone={s.owner.whatsapp} contract={null} kind="liquidacion" back={back} label="WhatsApp" text={text} />
                          {s.saved?.status === 'transferida' ? (
                            <form action={unmarkSettlement}><input type="hidden" name="owner" value={s.owner.id} /><input type="hidden" name="period" value={period} /><button className="btn btn-line sm">Deshacer</button></form>
                          ) : (
                            <form action={markSettlement}><input type="hidden" name="owner" value={s.owner.id} /><input type="hidden" name="period" value={period} /><button className="btn btn-primary sm" disabled={!s.lines.length}>Transferida</button></form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr><td><b>Total</b></td><td colSpan={3}></td><td className="num"><b>{money(tot)}</b></td><td colSpan={2}></td></tr></tfoot>
            </table>
          </div>
          <p className="small muted" style={{ margin: 0 }}>Cuentan los alquileres de {fmtPeriod(period).toLowerCase()} marcados como cobrados, la comisión que pusiste en cada contrato y los impuestos y servicios del mes que paga el propietario (o su parte, si están repartidos con el inquilino) y figuran como pagados.</p>
        </section>
      )}
    </>
  );
}
