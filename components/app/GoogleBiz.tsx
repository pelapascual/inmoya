import { googleCfg, gscQuery, gscTotals, ranges, safe, type GscRow } from '@/lib/server/google';
import { Kpi, delta } from '@/components/app/Charts';

const n0 = (n: number) => Math.round(n).toLocaleString('es-AR');
const pos = (n: number) => (n ? n.toFixed(1).replace('.', ',') : '–');

/** Resumen de Google (Search Console) solo para las páginas de un negocio: su página y sus fichas. */
export async function GoogleBiz({ slug, ids, days }: { slug: string; ids: number[]; days: number }) {
  if (!googleCfg().sa) return null;
  const d = days === 30 ? 28 : days;
  const r = ranges(d);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = [...(slug ? [`/inmobiliaria/${esc(slug)}`] : []), ...(ids.length ? [`/propiedad/(${ids.slice(0, 400).join('|')})-`] : [])];
  if (!parts.length) return null;
  const rx = `(${parts.join('|')})`;
  const [[t, e], [p], [qs], [pg]] = await Promise.all([
    safe(gscTotals(r.start, r.end, rx)),
    safe(gscTotals(r.pStart, r.pEnd, rx)),
    safe(gscQuery({ start: r.start, end: r.end, dims: ['query'], limit: 10, pageRegex: rx })),
    safe(gscQuery({ start: r.start, end: r.end, dims: ['page'], limit: 5, pageRegex: rx })),
  ]);
  if (e || !t) return null; // Si Google no responde, el panel sigue igual sin esta parte.
  return (
    <section className="card">
      <h2>Tus propiedades en Google</h2>
      <p className="small muted" style={{ margin: 0 }}>Cuántas veces aparecieron tus fichas y tu página en las búsquedas de Google y cuánta gente las tocó (últimos {d} días, con 2 días de demora).</p>
      <div className="kpis">
        <Kpi k="Aparecieron en Google" n={t.impressions} d={delta(t.impressions, p?.impressions || 0)} />
        <Kpi k="Clics desde Google" n={t.clicks} d={delta(t.clicks, p?.clicks || 0)} />
        <Kpi k="Puesto promedio" n={pos(t.position)} />
      </div>
      {(qs as GscRow[] | null)?.length ? (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Lo que buscaron</th><th>Clics</th><th>Veces que apareció</th><th>Puesto</th></tr></thead>
          <tbody>{(qs as GscRow[]).map((x) => <tr key={x.keys[0]}><td>{x.keys[0]}</td><td><b>{n0(x.clicks)}</b></td><td>{n0(x.impressions)}</td><td>{pos(x.position)}</td></tr>)}</tbody>
        </table></div>
      ) : <div className="empty"><strong>Todavía no hay búsquedas para tus páginas</strong><span className="small muted">Google tarda unos días en empezar a mostrar las propiedades nuevas.</span></div>}
      {(pg as GscRow[] | null)?.length ? (
        <p className="small muted" style={{ margin: 0 }}>Lo que más trae gente: {(pg as GscRow[]).map((x, i) => <span key={x.keys[0]}>{i > 0 && ' · '}<a href={x.keys[0]} target="_blank" rel="noopener">{decodeURI(x.keys[0].replace(/^https?:\/\/[^/]+/, '')).slice(0, 50)}</a> ({n0(x.clicks)})</span>)}</p>
      ) : null}
    </section>
  );
}
