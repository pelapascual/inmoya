import { db } from '@/lib/server/db';
import { indexStatus, indexSummary } from '@/lib/server/indices';
import { addIndexValue, deleteIndexValue, refreshIndices } from '@/lib/server/actions/indices';
import { AUTO_INDICES, INDEX_SOURCE, isMonthly } from '@/lib/indices';
import { fmtDate, indexLabel } from '@/lib/gestion';

export const metadata = { title: 'Índices de alquiler' };

const OK: Record<string, [string, string]> = {
  actualizado: ['okmsg', 'Índices actualizados.'],
  'con-errores': ['err', 'Algunos índices no se pudieron bajar. Mirá el detalle abajo; podés cargarlos a mano.'],
  cargado: ['okmsg', 'Valor cargado.'],
  faltan: ['err', 'Revisá la fecha y el valor.'],
};

export default async function Indices({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const st = indexStatus();
  const sum = new Map(indexSummary().map((r) => [r.kind, r]));
  const recent = (k: string) => db().prepare('SELECT date, value, source FROM g_index WHERE kind = ? ORDER BY date DESC LIMIT 8').all(k) as { date: string; value: number; source: string }[];
  return (
    <>
      <div className="ap-head">
        <div><h1>Índices de alquiler</h1><p>Los usa inmoya Gestión para calcular los aumentos. IPC, ICL y CER se bajan solos todos los días; Casa Propia se carga a mano.</p></div>
        <form action={refreshIndices}><button className="btn btn-primary">Actualizar ahora</button></form>
      </div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      {st && (
        <p className="small muted" style={{ margin: 0 }}>
          Última actualización: {new Date(st.at).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}.
          {Object.entries(st.err).map(([k, e]) => <span key={k} style={{ color: 'var(--sun-d)' }}> {k.toUpperCase()}: {e}.</span>)}
        </p>
      )}
      <div className="kpis">
        {AUTO_INDICES.map((k) => {
          const s = sum.get(k);
          return (
            <div key={k} className="kpi">
              <span className="k">{indexLabel(k)}</span>
              <span className="n" style={{ fontSize: 24 }}>{s ? s.value.toLocaleString('es-AR', { maximumFractionDigits: 4 }) : '—'}</span>
              <span className="small muted">{s ? `${isMonthly(k) ? 'Mes' : 'Día'}: ${isMonthly(k) ? s.last.slice(0, 7) : fmtDate(s.last)} · ${s.n} valores` : 'Sin datos'} · {INDEX_SOURCE[k]}</span>
            </div>
          );
        })}
      </div>
      <div className="two">
        <section className="card">
          <h2>Últimos valores</h2>
          <div className="halves">
            {AUTO_INDICES.map((k) => (
              <div key={k}>
                <h3>{indexLabel(k)}</h3>
                <table className="tbl"><tbody>
                  {recent(k).map((r) => (
                    <tr key={r.date}><td>{isMonthly(k) ? r.date.slice(0, 7) : r.date}</td><td className="num">{r.value.toLocaleString('es-AR', { maximumFractionDigits: 4 })}</td>
                      <td className="small muted">{r.source === 'manual' ? 'a mano' : ''}</td>
                      <td><form action={deleteIndexValue}><input type="hidden" name="kind" value={k} /><input type="hidden" name="date" value={r.date} /><button className="btn btn-line sm" aria-label="Borrar">×</button></form></td></tr>
                  ))}
                </tbody></table>
              </div>
            ))}
          </div>
        </section>
        <section className="card">
          <h2>Cargar un valor a mano</h2>
          <p className="small muted" style={{ margin: 0 }}>Para Casa Propia (lo publica el Ministerio de Desarrollo Territorial y Hábitat) o si alguna fuente no responde. En los mensuales poné el mes (AAAA-MM).</p>
          <form action={addIndexValue} style={{ display: 'grid', gap: 10 }}>
            <label className="fld"><span>Índice</span><select className="inp" name="kind">{AUTO_INDICES.map((k) => <option key={k} value={k}>{indexLabel(k)}</option>)}</select></label>
            <label className="fld"><span>Fecha o mes</span><input className="inp" name="date" placeholder="2026-11 o 2026-12-01" required /></label>
            <label className="fld"><span>Valor</span><input className="inp" name="value" inputMode="decimal" placeholder="1,0523" required /></label>
            <div><button className="btn btn-primary">Cargar</button></div>
          </form>
        </section>
      </div>
    </>
  );
}
