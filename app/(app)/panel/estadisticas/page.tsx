import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { PUBLIC_OFFSET } from '@/lib/server/listings';
import { clicks, daily, devices, heat, kpis, places, sources } from '@/lib/server/stats';
import { Cols, Funnel, HBars, Heat, Kpi, delta, mins } from '@/components/app/Charts';
import { PropPicker } from '@/components/app/PropPicker';
import { demand, demandLabel } from '@/lib/server/alerts';
import { GoogleBiz } from '@/components/app/GoogleBiz';

export default async function Estadisticas({ searchParams }: { searchParams: Promise<{ p?: string; d?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness();
  const days = [7, 30, 90].includes(Number(sp.d)) ? Number(sp.d) : 30;
  const mine = db().prepare('SELECT id, title, tipo, dorms, barrio FROM listings WHERE business_id = ? ORDER BY updated_at DESC').all(biz.id) as {
    id: number; title: string | null; tipo: string; dorms: number; barrio: string | null;
  }[];
  const pid = Number(sp.p) || 0;
  const prop = mine.some((m) => m.id === pid) ? PUBLIC_OFFSET + pid : undefined;
  const scope = { biz: biz.id, prop, days };
  const k = kpis(scope);
  const conv = k.views ? ((k.contacts + k.leads) / k.views) * 100 : 0;
  const q = (o: Record<string, string | number | undefined>) => '/panel/estadisticas?' + new URLSearchParams(Object.entries({ p: sp.p, d: days, ...o }).filter(([, v]) => v).map(([a, b]) => [a, String(b)])).toString();
  return (
    <>
      <div className="ap-head">
        <div><h1>Estadísticas</h1><p>Quién mira tus propiedades, desde dónde, cuánto tiempo y qué botones toca.</p></div>
      </div>
      <section className="card" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 14 }}>
        <PropPicker options={mine.map((m) => ({ id: m.id, label: m.title || `${m.tipo === 'Depto' ? 'Departamento' : m.tipo} ${m.dorms} dorm.${m.barrio ? ' · ' + m.barrio : ''}` }))} value={pid} days={days} />
        <div className="row" role="group" aria-label="Período">
          {[7, 30, 90].map((d) => <Link key={d} href={q({ d })} className="chip" aria-pressed={d === days} style={{ textDecoration: 'none' }}>{d} días</Link>)}
        </div>
      </section>
      <div className="kpis">
        <Kpi k="Visitas a la ficha" n={k.views} d={delta(k.views, k.prevViews)} />
        <Kpi k="Personas distintas" n={k.people}><span className="small muted">{k.people ? Math.round((k.returning / k.people) * 100) : 0}% volvió más de una vez</span></Kpi>
        <Kpi k="Tiempo promedio en la ficha" n={mins(k.avgMs)} />
        <Kpi k="Contactos" n={k.contacts + k.leads}><span className="small muted">{conv.toFixed(1).replace('.', ',')}% de las visitas</span></Kpi>
        <Kpi k="Guardada en favoritos" n={k.favs} />
      </div>
      <div className="two">
        <section className="card"><h2>Visitas por día</h2><Cols rows={daily(scope)} /></section>
        <section className="card">
          <h2>De la búsqueda a la consulta</h2>
          <Funnel rows={[['La vieron en resultados', k.seen], ['Abrieron la ficha', k.views], ['Vieron videos o 360', k.plays], ['Tocaron contactar', k.contacts], ['Mandaron consulta', k.leads]]} />
        </section>
      </div>
      <div className="halves">
        <section className="card"><h2>Clics en cada botón</h2><HBars rows={clicks(scope)} /></section>
        <section className="card">
          <h2>De dónde vienen</h2>
          <h3 className="small muted">Lugar del visitante</h3>
          <HBars rows={places(scope)} empty="El lugar aparece cuando el sitio está detrás de Cloudflare (gratis)." />
          <h3 className="small muted">Cómo llegaron</h3>
          <HBars rows={sources(scope)} />
        </section>
      </div>
      <div className="halves">
        <section className="card"><h2>Cuándo miran</h2><p className="small muted" style={{ margin: 0 }}>Más oscuro, más visitas. Hora de Argentina.</p><Heat m={heat(scope)} /></section>
        <section className="card">
          <h2>Con qué miran</h2>
          <HBars rows={devices(scope)} unit="%" />
          <p className="tiny muted" style={{ margin: 0 }}>Datos agregados y anónimos, nunca por persona. No guardamos IP ni usamos cookies de seguimiento.</p>
        </section>
      </div>
      <GoogleBiz slug={pid ? '' : biz.slug} ids={(pid ? mine.filter((m) => m.id === pid) : mine).map((m) => PUBLIC_OFFSET + m.id)} days={days} />
      {(() => {
        const zs: string[] = JSON.parse(biz.zones || '[]');
        const rows = demand({ zonas: zs, onlyUnmet: true }).slice(0, 10);
        return (
          <section className="card">
            <h2>Lo que buscan en tus zonas y no encuentran</h2>
            <p className="small muted" style={{ margin: 0 }}>Gente que dejó una alerta en inmoya en los últimos 90 días y todavía no tiene nada para ver. Si tenés algo así, cargalo: les avisamos.</p>
            {!rows.length ? <div className="empty"><strong>Por ahora no hay búsquedas sin cubrir</strong></div> : (
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>Búsqueda</th><th>Personas esperando</th></tr></thead>
                <tbody>{rows.map((r, i) => <tr key={i}><td>{demandLabel(r)}</td><td><b>{r.unmet}</b></td></tr>)}</tbody>
              </table></div>
            )}
          </section>
        );
      })()}
    </>
  );
}
