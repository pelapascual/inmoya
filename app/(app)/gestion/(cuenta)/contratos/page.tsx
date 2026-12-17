import Link from 'next/link';
import { contractsOf, requireGestion } from '@/lib/server/gestion';
import { daysBetween, fmtDate, indexShort, money, nextAdjust, today, everyLabel } from '@/lib/gestion';

export const metadata = { title: 'Contratos' };

export default async function Contratos({ searchParams }: { searchParams: Promise<{ f?: string; ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const f = sp.f === 'terminados' ? 'terminados' : 'vigentes';
  const rows = contractsOf(biz.id, f === 'vigentes' ? "c.status IN ('vigente','borrador')" : "c.status NOT IN ('vigente','borrador')");
  const d = today();
  return (
    <>
      <div className="ap-head">
        <div><h1>Contratos</h1><p>Plazos, montos, ajustes y el contrato firmado de cada alquiler.</p></div>
        <div className="row">
          <Link href="/gestion/contratos/nuevo?antes=1" className="btn btn-line" title="Una administración que ya llevabas: cuotas e historial desde la fecha que pongas">Pasar una de antes</Link>
          <Link href="/gestion/contratos/nuevo" className="btn btn-primary">Nuevo contrato</Link>
        </div>
      </div>
      {sp.ok === 'borrado' && <div className="okmsg" role="status">Listo, lo borramos.</div>}
      <nav className="gtabs" aria-label="Filtrar">
        <Link href="/gestion/contratos" aria-current={f === 'vigentes' ? 'page' : undefined}>Vigentes</Link>
        <Link href="/gestion/contratos?f=terminados" aria-current={f === 'terminados' ? 'page' : undefined}>Terminados</Link>
      </nav>
      <section className="card">
        {!rows.length ? (
          <div className="empty"><strong>{f === 'vigentes' ? 'No hay contratos vigentes' : 'No hay contratos terminados'}</strong>{f === 'vigentes' && <Link href="/gestion/contratos/nuevo" className="btn btn-primary">Cargar el primero</Link>}</div>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Propiedad</th><th>Inquilino</th><th className="num">Alquiler</th><th>Ajuste</th><th>Próximo ajuste</th><th>Termina</th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const next = nextAdjust(c);
                  const left = daysBetween(d, c.end);
                  return (
                    <tr key={c.id}>
                      <td><Link href={`/gestion/contratos/${c.id}`}><b>{c.unit_name}</b></Link>{c.status === 'borrador' && <> <span className="pill w">Por completar</span></>}{!c.file && <div className="small muted">Sin contrato subido</div>}</td>
                      <td>{c.tenant_name ?? <span className="muted">—</span>}</td>
                      <td className="num">{money(c.rent, c.currency)}</td>
                      <td className="small">{indexShort(c.index_kind)}{c.index_kind === 'fijo' ? ` ${c.index_pct}%` : ''}{c.index_kind !== 'sin' ? <div className="muted">{everyLabel(c.index_every).toLowerCase()}</div> : null}</td>
                      <td>{next ? <span className={next <= d ? 'pill b' : 'pill n'}>{fmtDate(next)}</span> : <span className="muted">—</span>}</td>
                      <td>{fmtDate(c.end)}{c.status === 'vigente' && left <= 90 && <div className="small" style={{ color: 'var(--sun-d)' }}>{left < 0 ? 'Ya venció' : `En ${left} días`}</div>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
