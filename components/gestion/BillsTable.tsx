import { billState, fileUrl } from '@/lib/server/gestion';
import { deleteBill, payBill, repeatBill, unpayBill } from '@/lib/server/actions/gestion';
import { StatePill } from './Wa';
import { FilePick } from './FilePick';
import { billLabel, fmtDate, fmtPeriod, money, payerLabel } from '@/lib/gestion';

export type BillRow = { id: number; kind: string; period: string | null; amount: number; due: string | null; payer: string; status: string; receipt: string | null; note: string | null; unit?: string };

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
            return (
              <tr key={b.id}>
                <td><b>{billLabel(b.kind)}</b>{b.period && <div className="small muted">{fmtPeriod(b.period)}</div>}{b.note && <div className="small muted">{b.note}</div>}</td>
                {showUnit && <td>{b.unit}</td>}
                <td className="num">{b.amount ? money(b.amount) : '—'}</td>
                <td>{fmtDate(b.due)}</td>
                <td className="small">{payerLabel(b.payer)}</td>
                <td><StatePill s={s} />{b.receipt && <div><a className="small" href={fileUrl(b.receipt)!} target="_blank">Ver comprobante</a></div>}</td>
                <td>
                  <div className="ginline">
                    {s !== 'pagado' ? (
                      <form action={payBill} className="ginline">{hid(b.id)}<FilePick name="receipt" label="📎 Comprobante" /><button className="btn btn-primary sm">Pagado</button></form>
                    ) : (
                      <form action={unpayBill}>{hid(b.id)}<button className="btn btn-line sm">Deshacer</button></form>
                    )}
                    <form action={repeatBill}>{hid(b.id)}<button className="btn btn-line sm" title="Copiar para el mes que viene">Repetir</button></form>
                    <form action={deleteBill}>{hid(b.id)}<button className="btn btn-line sm" aria-label="Borrar">×</button></form>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
