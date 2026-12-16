import Link from 'next/link';
import { actions, clicks, daily, devices, heat, kpis, places, siteTotals, sources, topSearches } from '@/lib/server/stats';
import { db } from '@/lib/server/db';
import { Cols, Funnel, HBars, Heat, Kpi, mins } from '@/components/app/Charts';

/** Analítica del sitio. Se usa en /admin/analitica y en la pestaña Estadísticas de Todo lo publicado. */
export function AnaliticaView({ d, base = '/admin/analitica?', embedded }: { d?: string; base?: string; embedded?: boolean }) {
  const days = [7, 30, 90].includes(Number(d)) ? Number(d) : 30;
  const s = { days };
  const t = siteTotals(days);
  const k = kpis(s);
  const since = Date.now() - days * 864e5;
  const pages = db().prepare(
    `SELECT CASE WHEN path LIKE '/propiedad/%' THEN 'Fichas de propiedades' WHEN path LIKE '/buscar%' THEN 'Buscador' WHEN path LIKE '/busca-tu-casa%' THEN 'Buscá tu casa'
       WHEN path LIKE '/inmobiliaria/%' THEN 'Páginas de negocios' WHEN path = '/' THEN 'Portada' ELSE path END k, COUNT(*) n
     FROM events WHERE type = 'pageview' AND ts >= ? GROUP BY k ORDER BY n DESC LIMIT 8`,
  ).all(since) as { k: string; n: number }[];
  return (
    <>
      <div className="ap-head">
        {embedded ? <p className="small muted" style={{ margin: 0 }}>Medición propia del sitio, sin cookies de terceros. Lo de Google (búsquedas y Analytics) está en <Link href="/admin/google">Google</Link>.</p> : <div><h1>Analítica del sitio</h1><p>Medición propia, sin cookies de terceros ni Google Analytics. Nada identifica a una persona.</p></div>}
        <div className="row">{[7, 30, 90].map((d) => <Link key={d} href={`${base}d=${d}`} className="chip" aria-pressed={d === days} style={{ textDecoration: 'none' }}>{d} días</Link>)}</div>
      </div>
      <div className="kpis">
        <Kpi k="Páginas vistas" n={t.pv} />
        <Kpi k="Personas distintas" n={t.people} />
        <Kpi k="Tiempo promedio por visita" n={mins(t.avgMs)} />
        <Kpi k="Se van sin hacer nada" n={Math.round(t.bounce * 100) + '%'} />
        <Kpi k="Visitas a fichas" n={k.views} />
      </div>
      <div className="two">
        <section className="card"><h2>Páginas vistas por día</h2><Cols rows={daily(s, 'pageview')} /></section>
        <section className="card"><h2>Embudo del portal</h2>
          <Funnel rows={[['Entraron', t.people], ['Vieron propiedades', k.seen ? Math.min(k.seen, t.people) : 0], ['Abrieron una ficha', k.people], ['Tocaron contactar', k.contacts], ['Mandaron consulta', k.leads]]} />
        </section>
      </div>
      <div className="halves">
        <section className="card"><h2>Qué tocan</h2><HBars rows={clicks(s)} /><h3 className="small muted">Acciones</h3><HBars rows={actions(s)} /></section>
        <section className="card"><h2>Qué secciones ven</h2><HBars rows={pages.map((p) => ({ label: p.k, n: p.n }))} /><h3 className="small muted">Lo que le preguntan a Moya</h3><HBars rows={topSearches(days)} /></section>
      </div>
      <div className="halves">
        <section className="card"><h2>De dónde entran</h2><HBars rows={places(s)} empty="Activá en Cloudflare: Rules → Managed Transforms → Add visitor location headers." /><h3 className="small muted">Canal</h3><HBars rows={sources(s)} /></section>
        <section className="card"><h2>Cuándo entran</h2><Heat m={heat(s)} /><h3 className="small muted">Dispositivo</h3><HBars rows={devices(s)} unit="%" /></section>
      </div>
      <section className="card">
        <h2>Privacidad</h2>
        <div className="row"><span className="pill">Sin cookies de seguimiento</span><span className="pill">IP nunca guardada</span><span className="pill">Datos borrados a los 13 meses</span><span className="pill">Negocios ven solo agregados</span><span className="pill w">Pendiente: inscribir la base ante la AAIP</span></div>
      </section>
    </>
  );
}
