import { billState, fileUrl } from '@/lib/server/gestion';
import { deleteBill, payBill, repeatBill, reviewBill, setBillPayer, unpayBill } from '@/lib/server/actions/gestion';
import { StatePill } from './Wa';
import { FilePick } from './FilePick';
import { PAYERS, billLabel, billPart, catLabel, fmtDate, fmtPeriod, money, otherPayer, payerText } from '@/lib/gestion';

export type BillRow = {
  id: number; kind: string; category?: string; period: string | null; amount: number; due: string | null; payer: string; share?: number | null; status: string; receipt: string | null; note: string | null;
  source?: string; approval?: string; review_note?: string | null; unit?: string;
};

export function BillsTable({ rows, back, showUnit }: { rows: BillRow[]; back: string; showUnit?: boolean }) {
  if (!rows.length) return <p className="small muted" style={{ margin: 0 }}>No hay nada cargado acá.</p>;
  const hid = (id: number) => (<><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /></>);
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr><th>Qué</th>{showUnit && <th>Propiedad</th>}<th className="num">Monto</th><th>Vence</th><th>Paga</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {rows.map((b) => {
            const s = billState(b);
            const toReview = b.approval === 'pendiente';
            return (
              <tr key={b.id} className={toReview ? 'gbill-review' : b.approval === 'rechazado' ? 'gbill-rej' : undefined}>
                <td>
                  <b>{billLabel(b.kind)}</b> {b.category && <span className={`gcat gcat-${b.category}`}>{catLabel(b.category)}</span>}
                  {b.source === 'inquilino' && <div className="small" style={{ color: 'var(--sun-d)' }}>Lo cargó el inquilino</div>}
                  {b.period && <div className="small muted">{fmtPeriod(b.period)}</div>}
                  {b.note && <div className="small muted">{b.note}</div>}
                  {b.review_note && <div className="small muted">Respuesta: {b.review_note}</div>}
                </td>
                {showUnit && <td>{b.unit}</td>}
                <td className="num">{b.amount ? money(b.amount) : '—'}</td>
                <td>{fmtDate(b.due)}</td>
                <td className="small">
                  {payerText(b)}
                  {(b.share ?? 100) < 100 && b.amount > 0 && otherPayer(b.payer) && <div className="muted">{money(billPart(b, b.payer))} y {money(billPart(b, otherPayer(b.payer)!))}</div>}
                  {!toReview && (
                    <details className="gmore"><summary className="small">Repartir</summary>
                      <form action={setBillPayer} className="ginline">{hid(b.id)}
                        <select className="inp" name="payer" defaultValue={b.payer} aria-label="Quién lo paga">{PAYERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select>
                        <input className="inp" name="share" type="number" min={1} max={100} defaultValue={b.share ?? 100} style={{ width: 70 }} aria-label="Porcentaje que le toca" />%
                        <button className="btn btn-line sm">OK</button>
                      </form>
                      <small className="muted">El resto le toca al {b.payer === 'propietario' ? 'inquilino' : 'propietario'}.</small>
                    </details>
                  )}
                </td>
                <td>
                  {toReview ? <span className="pill w">Para aprobar</span> : b.approval === 'rechazado' ? <span className="pill b">Rechazado</span> : <StatePill s={s} />}
                  {b.receipt && <div><a className="small" href={fileUrl(b.receipt)!} target="_blank">Ver comprobante</a></div>}
                </td>
                <td>
                  {toReview ? (
                    <div style={{ display: 'grid', gap: 6 }}>
                      <form action={reviewBill} className="ginline">{hid(b.id)}<input type="hidden" name="decision" value="aprobar" />
                        <select className="inp" name="payer" defaultValue={b.payer} aria-label="Quién lo paga">{PAYERS.map((p) => <option key={p.id} value={p.id}>Paga: {p.label}</option>)}</select>
                        <input className="inp" name="share" type="number" min={1} max={100} defaultValue={b.share ?? 100} style={{ width: 70 }} aria-label="Porcentaje que le toca" title="% que le toca; el resto, a la otra parte" />%
                        <button className="btn btn-primary sm">Aprobar</button>
                      </form>
                      <form action={reviewBill} className="ginline">{hid(b.id)}<input type="hidden" name="decision" value="rechazar" />
                        <input className="inp" name="review_note" placeholder="Motivo (opcional)" maxLength={300} style={{ width: 170 }} />
                        <button className="btn btn-line sm">Rechazar</button>
                      </form>
                    </div>
                  ) : (
                    <div className="ginline">
                      {b.approval === 'rechazado' ? (
                        <form action={reviewBill}>{hid(b.id)}<input type="hidden" name="decision" value="aprobar" /><button className="btn btn-line sm">Aprobar igual</button></form>
                      ) : s !== 'pagado' ? (
                        <form action={payBill} className="ginline">{hid(b.id)}<FilePick name="receipt" label="📎 Comprobante" /><button className="btn btn-primary sm">Pagado</button></form>
                      ) : (
                        <form action={unpayBill}>{hid(b.id)}<button className="btn btn-line sm">Deshacer</button></form>
                      )}
                      {b.approval !== 'rechazado' && <form action={repeatBill}>{hid(b.id)}<button className="btn btn-line sm" title="Copiar para el mes que viene">Repetir</button></form>}
                      <form action={deleteBill}>{hid(b.id)}<button className="btn btn-line sm" aria-label="Borrar">×</button></form>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
