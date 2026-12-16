import { notFound } from 'next/navigation';
import { requireGestion } from '@/lib/server/gestion';
import { fmtLong, settlementsFor } from '@/lib/server/gestion-docs';
import { fmtPeriod, money, today } from '@/lib/gestion';
import { PrintBar } from '@/components/gestion/PrintBar';

export const metadata = { title: 'Liquidación al propietario' };

export default async function Liquidacion({ searchParams }: { searchParams: Promise<{ owner?: string; mes?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const period = /^\d{4}-\d{2}$/.test(sp.mes ?? '') ? sp.mes! : today().slice(0, 7);
  const s = settlementsFor(biz.id, period, Number(sp.owner) || -1)[0];
  if (!s) notFound();
  const m = (n: number) => money(n, s.currency);
  return (
    <>
      <PrintBar back={`/gestion/liquidaciones?mes=${period}`} />
      <article className="gsheet">
        <div className="gs-head">
          <div>
            <h1>Liquidación de alquileres</h1>
            <div className="gs-muted">{fmtPeriod(period)} · emitida el {fmtLong(today())}</div>
            <div style={{ marginTop: 8 }}>Propietario: <b>{s.owner.name}</b>{s.owner.cuit ? ` · CUIT ${s.owner.cuit}` : s.owner.doc ? ` · DNI ${s.owner.doc}` : ''}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            {biz.logo ? <img src={biz.logo} alt={biz.name} /> : <b>{biz.name}</b>}
            {biz.logo && <div className="gs-muted">{biz.name}</div>}
          </div>
        </div>
        <table>
          <thead><tr><th>Concepto</th><th className="r">Importe</th></tr></thead>
          <tbody>
            {s.lines.filter((l) => l.kind === 'alquiler').map((l, i) => <tr key={`a${i}`}><td>{l.label}</td><td className="r">{m(l.amount)}</td></tr>)}
            {s.commission > 0 && <tr><td>Comisión por administración</td><td className="r">− {m(s.commission)}</td></tr>}
            {s.lines.filter((l) => l.kind === 'gasto').map((l, i) => <tr key={`g${i}`}><td>{l.label}</td><td className="r">− {m(l.amount)}</td></tr>)}
            {!s.lines.length && <tr><td colSpan={2} className="gs-muted">No hubo cobros ni gastos este mes.</td></tr>}
            <tr className="gs-total"><td>Total a transferir</td><td className="r">{m(s.total)}</td></tr>
          </tbody>
        </table>
        {s.saved?.paid_at && <p className="gs-muted">Transferido el {new Date(s.saved.paid_at).toLocaleDateString('es-AR')}.</p>}
        <div className="gs-sign"><div>{biz.name}</div></div>
      </article>
    </>
  );
}
