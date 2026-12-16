import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadReport, touchReport, type RLine } from '@/lib/server/reports';
import { PrintBar } from '@/components/gestion/PrintBar';
import { fmtPeriod, money, today } from '@/lib/gestion';
import { fmtLong } from '@/lib/server/gestion-docs';

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const r = loadReport(token);
  return { title: { absolute: r ? `Reporte de ${fmtPeriod(r.period).toLowerCase()} · ${r.biz.name}` : 'Reporte' }, robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default async function Reporte({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = loadReport(token);
  if (!r) notFound();
  touchReport(token);
  const m = (n: number) => money(n, r.currency);
  const rows = (l: RLine[]) => l.map((x, i) => (
    <tr key={i}><td>{x.label}{x.detail && <div className="gs-muted">{x.detail}</div>}{x.state && <div className="gs-muted">{x.state}</div>}</td><td className="r">{x.sign < 0 && r.kind === 'propietario' ? '− ' : ''}{m(x.amount)}</td></tr>
  ));
  const owner = r.kind === 'propietario';
  return (
    <div className="gprint">
      <PrintBar label="Descargar PDF" hint="Para guardarlo, elegí &quot;Guardar como PDF&quot;." />
      <article className="gsheet grep">
        <div className="gs-head">
          <div className="grep-logos">
            {r.biz.logo ? <img src={r.biz.logo} alt={r.biz.name} /> : <b style={{ fontSize: 18 }}>{r.biz.name}</b>}
          </div>
          <div style={{ textAlign: 'right' }}>
            <img src="/brand/logo-fondo-claro.svg" alt="inmoya" style={{ height: 26 }} />
            <div className="gs-muted">Gestión</div>
          </div>
        </div>
        <h1>Reporte de {fmtPeriod(r.period).toLowerCase()}</h1>
        <p className="gs-muted" style={{ margin: '0 0 14px' }}>{owner ? 'Propietario' : 'Inquilino'}: <b style={{ color: '#111' }}>{r.person.name}</b> · {r.biz.name}{r.biz.cuit ? ` · CUIT ${r.biz.cuit}` : ''} · emitido el {fmtLong(today())}</p>

        {owner ? (
          <table>
            <thead><tr><th>Ingresos</th><th className="r">Importe</th></tr></thead>
            <tbody>
              {r.income.length ? rows(r.income) : <tr><td colSpan={2} className="gs-muted">No se cobraron alquileres este mes.</td></tr>}
              <tr className="gs-sub"><td>Total cobrado</td><td className="r">{m(r.totalIn)}</td></tr>
            </tbody>
            <thead><tr><th>Egresos</th><th className="r" /></tr></thead>
            <tbody>
              {r.expense.length ? rows(r.expense) : <tr><td colSpan={2} className="gs-muted">Sin egresos.</td></tr>}
              <tr className="gs-sub"><td>Total egresos</td><td className="r">− {m(r.totalOut)}</td></tr>
              <tr className="gs-total"><td>Saldo a tu favor</td><td className="r">{m(r.totalIn - r.totalOut)}</td></tr>
            </tbody>
          </table>
        ) : (
          <table>
            <thead><tr><th>Lo que pagaste</th><th className="r">Importe</th></tr></thead>
            <tbody>
              {r.expense.length ? rows(r.expense) : <tr><td colSpan={2} className="gs-muted">No hay pagos registrados este mes.</td></tr>}
              <tr className="gs-sub"><td>Total pagado</td><td className="r">{m(r.totalOut)}</td></tr>
            </tbody>
            {r.income.length > 0 && (
              <>
                <thead><tr><th>A tu favor (reintegros)</th><th className="r" /></tr></thead>
                <tbody>{rows(r.income)}<tr className="gs-sub"><td>Total a tu favor</td><td className="r">{m(r.totalIn)}</td></tr></tbody>
              </>
            )}
          </table>
        )}

        {r.pending.length > 0 && (
          <table>
            <thead><tr><th>{owner ? 'Falta cobrar' : 'Te queda pendiente'}</th><th className="r" /></tr></thead>
            <tbody>{rows(r.pending)}</tbody>
          </table>
        )}
        <p className="gs-muted" style={{ marginTop: 24 }}>Reporte generado con inmoya Gestión con los datos cargados por {r.biz.name}.{r.biz.whatsapp ? ` Consultas: WhatsApp ${r.biz.whatsapp}.` : ''}{r.biz.email ? ` ${r.biz.email}` : ''}</p>
      </article>
    </div>
  );
}
