import Link from 'next/link';
import { actions, businessRanking, clicks, daily, devices, heat, kpis, landingPages, liveNow, places, siteTotalsRange, sourceConversion, sources, topProps, topSearches, topZones } from '@/lib/server/stats';
import { db } from '@/lib/server/db';
import { Cols, Funnel, HBars, Heat, Kpi, delta, mins } from '@/components/app/Charts';
import { propById, zoneName } from '@/lib/data';
import { tipoDef } from '@/lib/tipos';
import type { ZoneId } from '@/lib/types';

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '–');
const zn = (z: string | null) => {
  try {
    return z ? zoneName(z as ZoneId) : '';
  } catch {
    return z ?? '';
  }
};

/** Analítica del sitio. Se usa en /admin/analitica y en la pestaña Estadísticas de Todo lo publicado. */
export function AnaliticaView({ d, base = '/admin/analitica?', embedded }: { d?: string; base?: string; embedded?: boolean }) {
  const days = [7, 30, 90].includes(Number(d)) ? Number(d) : 30;
  const s = { days };
  const since = Date.now() - days * 864e5;
  const t = siteTotalsRange(since, Date.now());
  const prev = siteTotalsRange(since - days * 864e5, since);
  const k = kpis(s);
  const live = liveNow();
  const props = topProps(days);
  const ranking = businessRanking(days);
  const conv = sourceConversion(days);
  const pages = db().prepare(
    `SELECT CASE WHEN path LIKE '/propiedad/%' THEN 'Fichas de propiedades' WHEN path LIKE '/buscar%' THEN 'Buscador' WHEN path LIKE '/busca-tu-casa%' THEN 'Buscá tu casa'
       WHEN path LIKE '/inmobiliaria/%' THEN 'Páginas de negocios' WHEN path = '/' THEN 'Portada' ELSE path END k, COUNT(*) n
     FROM events WHERE type = 'pageview' AND ts >= ? GROUP BY k ORDER BY n DESC LIMIT 8`,
  ).all(since) as { k: string; n: number }[];
  return (
    <>
      <div className="ap-head">
        {embedded ? <p className="small muted" style={{ margin: 0 }}>Medición propia del sitio, sin cookies de terceros. Lo de Google (búsquedas y Analytics) está en <Link href="/admin/google">Google</Link>. <span className="pill" title="Personas con actividad en los últimos 5 minutos" style={{ verticalAlign: 'middle', fontSize: 14 }}>● {live} {live === 1 ? 'persona' : 'personas'} ahora</span></p> : <div><h1>Analítica del sitio <span className="pill" title="Personas con actividad en los últimos 5 minutos" style={{ verticalAlign: 'middle', fontSize: 14 }}>● {live} {live === 1 ? 'persona' : 'personas'} ahora</span></h1><p>Medición propia, sin cookies de terceros ni Google Analytics. Nada identifica a una persona.</p></div>}
        <div className="row">{[7, 30, 90].map((d) => <Link key={d} href={`${base}d=${d}`} className="chip" aria-pressed={d === days} style={{ textDecoration: 'none' }}>{d} días</Link>)}</div>
      </div>
      <div className="kpis">
        <Kpi k="Páginas vistas" n={t.pv} d={delta(t.pv, prev.pv)} neg={t.pv < prev.pv} />
        <Kpi k="Personas distintas" n={t.people} d={delta(t.people, prev.people)} neg={t.people < prev.people} />
        <Kpi k="Tiempo promedio por visita" n={mins(t.avgMs)} d={delta(t.avgMs, prev.avgMs)} neg={t.avgMs < prev.avgMs} />
        <Kpi k="Se van sin hacer nada" n={Math.round(t.bounce * 100) + '%'} d={prev.people ? `${Math.round(prev.bounce * 100)}% el período anterior` : undefined} neg={t.bounce > prev.bounce} />
        <Kpi k="Visitas a fichas" n={t.views} d={delta(t.views, prev.views)} neg={t.views < prev.views} />
        <Kpi k="Consultas enviadas" n={t.leads} d={delta(t.leads, prev.leads)} neg={t.leads < prev.leads} />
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
        <h2>Propiedades más vistas</h2>
        {props.length ? (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Propiedad</th><th>Negocio</th><th>Vistas</th><th>Personas</th><th>Tocaron contactar</th><th>Consultas</th><th>Contactan</th></tr></thead><tbody>
            {props.map((p) => {
              const demo = p.title == null && p.tipo == null ? propById(p.prop_id) : null;
              const tipo = p.tipo ?? demo?.tipo;
              const name = p.title || [tipo ? tipoDef(tipo).name : 'Propiedad', zn(p.zona ?? demo?.zona ?? null)].filter(Boolean).join(' en ');
              return (
                <tr key={p.prop_id}>
                  <td><a href={`/propiedad/${p.prop_id}`} target="_blank" rel="noopener">{name}</a>{!p.biz && <span className="small muted"> · ejemplo</span>}</td>
                  <td>{p.biz ?? '–'}</td><td><b>{p.views}</b></td><td>{p.people}</td><td>{p.contacts}</td><td>{p.leads}</td><td>{pct(p.contacts + p.leads, p.people)}</td>
                </tr>
              );
            })}
          </tbody></table></div>
        ) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay datos.</p>}
      </section>
      <div className="halves">
        <section className="card"><h2>Zonas que más miran</h2><p className="small muted" style={{ marginTop: 0 }}>Fichas abiertas de propiedades reales, por zona.</p><HBars rows={topZones(days).map((z) => ({ label: zn(z.zona), n: z.views }))} /></section>
        <section className="card"><h2>Por dónde entran</h2><p className="small muted" style={{ marginTop: 0 }}>Primera página de cada visita.</p><HBars rows={landingPages(days)} /></section>
      </div>
      <section className="card">
        <h2>Qué canal trae consultas</h2>
        <p className="small muted" style={{ marginTop: 0 }}>De la gente que entró por cada lado, cuántos abrieron una propiedad y cuántos contactaron (WhatsApp, llamada, visita o consulta).</p>
        {conv.length ? (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Canal</th><th>Personas</th><th>Abrieron una ficha</th><th>Contactaron</th><th>Conversión</th></tr></thead><tbody>
            {conv.map((c) => <tr key={c.source}><td><b>{c.source}</b></td><td>{c.people}</td><td>{c.fichas}</td><td>{c.contacted}</td><td><b>{pct(c.contacted, c.people)}</b></td></tr>)}
          </tbody></table></div>
        ) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay datos.</p>}
      </section>
      <section className="card">
        <h2>Ranking de negocios</h2>
        <p className="small muted" style={{ marginTop: 0 }}>Sirve para ver a quién le está funcionando inmoya y a quién conviene llamar para ofrecerle destacar o mejorar fotos.</p>
        {ranking.length ? (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Negocio</th><th>Plan</th><th>Publicadas</th><th>Vistas</th><th>WhatsApp</th><th>Todos los contactos</th><th>Consultas</th><th>Contactos cada 100 vistas</th></tr></thead><tbody>
            {ranking.map((b) => (
              <tr key={b.id}>
                <td><a href={`/inmobiliaria/${b.slug}`} target="_blank" rel="noopener"><b>{b.name}</b></a></td><td>{b.plan}</td><td>{b.props}</td><td><b>{b.views}</b></td><td>{b.whatsapp}</td><td>{b.contacts}</td><td>{b.leads}</td>
                <td>{b.views ? Math.round(((b.contacts + b.leads) / b.views) * 100) : '–'}</td>
              </tr>
            ))}
          </tbody></table></div>
        ) : <p className="small muted" style={{ margin: 0 }}>Todavía no hay negocios activos.</p>}
      </section>
      <section className="card">
        <h2>Privacidad</h2>
        <div className="row"><span className="pill">Sin cookies de seguimiento</span><span className="pill">IP nunca guardada</span><span className="pill">Datos borrados a los 13 meses</span><span className="pill">Negocios ven solo agregados</span><span className="pill w">Pendiente: inscribir la base ante la AAIP</span></div>
      </section>
    </>
  );
}
