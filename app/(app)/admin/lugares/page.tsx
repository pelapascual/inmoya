import type { Metadata } from 'next';
import { countByCat, importInfo, mapSpots, overpassUrl } from '@/lib/server/places';
import { runOSM, uploadOSM } from '@/lib/server/actions/lugares';
import { PLACE_CATS } from '@/lib/places-cats';
import { ZONES } from '@/lib/data';
import { Kpi } from '@/components/app/Charts';

export const metadata: Metadata = { title: 'Lugares del mapa' };

export default async function Lugares({ searchParams }: { searchParams: Promise<{ ok?: string; err?: string }> }) {
  const sp = await searchParams;
  const cnt = countByCat();
  const info = importInfo();
  const spots = mapSpots();
  const total = PLACE_CATS.filter((c) => !c.diet).reduce((a, c) => a + (cnt.get(c.id) ?? 0), 0);
  return (
    <>
      <div className="ap-head">
        <div><h1>Lugares del mapa</h1><p>Súper, escuelas, facultades, restaurantes, opciones sin TACC y más. Se usan en Buscá tu casa y en “Qué hay cerca” de cada ficha.</p></div>
        <form action={runOSM}><button className="btn btn-primary">Actualizar desde OpenStreetMap</button></form>
      </div>
      {sp.ok && <div className="okmsg" role="status">Lugares actualizados.</div>}
      {sp.err === '1' && <div className="err" role="alert">El servidor no pudo conectarse a OpenStreetMap. Probá en un rato, o usá la opción de subir el archivo (abajo).</div>}
      {sp.err === '2' && <div className="err" role="alert">Ese archivo no parece una descarga de OpenStreetMap. Bajalo con el link de abajo y subilo tal cual.</div>}
      <div className="kpis">
        <Kpi k="Lugares cargados" n={total.toLocaleString('es-AR')} />
        <Kpi k="Con opción veggie" n={cnt.get('veggie') ?? 0} />
        <Kpi k="Con opción sin TACC" n={cnt.get('sintacc') ?? 0} />
        <Kpi k="Última actualización" n={info ? new Date(info.at).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : 'Nunca'}><span className="small muted">Se actualiza sola una vez por mes</span></Kpi>
      </div>
      <div className="bn-cols">
        <section className="card">
          <h2>Por rubro</h2>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Rubro</th><th>Lugares</th><th>Fuente</th></tr></thead>
            <tbody>{PLACE_CATS.map((c) => (
              <tr key={c.id}><td><span className="near-ic" style={{ background: c.color, width: 24, height: 24, fontSize: 11, borderRadius: 7, display: 'inline-grid', marginRight: 8, verticalAlign: 'middle' }}>{c.icon}</span>{c.plural}</td>
                <td>{(cnt.get(c.id) ?? 0).toLocaleString('es-AR')}</td><td className="small muted">{c.diet ? 'Restaurantes, cafés y dietéticas que lo informan' : 'OpenStreetMap'}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
        <aside className="bn-side" style={{ position: 'static' }}>
          <section className="card">
            <h2>En el mapa</h2>
            <svg viewBox="80 0 460 440" role="img" aria-label="Lugares cargados sobre el mapa de Gran Mendoza" style={{ width: '100%', background: '#EFE8DC', borderRadius: 14 }}>
              {ZONES.map((z) => <text key={z.id} x={z.x} y={z.y} textAnchor="middle" fontSize="13" fontWeight={700} fill="#13212C" opacity={0.35}>{z.name}</text>)}
              {PLACE_CATS.filter((c) => !c.diet).flatMap((c) => (spots[c.id] ?? []).map((q, i) => <circle key={c.id + i} cx={q.x} cy={q.y} r={2.4} fill={c.color} opacity={0.8} />))}
            </svg>
          </section>
          <section className="card">
            <h2>Plan B: subir el archivo</h2>
            <p className="small muted" style={{ margin: 0 }}>Si el botón de arriba falla, abrí <a href={overpassUrl()} target="_blank" rel="noopener">este link</a> (tarda un minuto y baja un archivo), y subilo acá.</p>
            <form action={uploadOSM} className="row"><input className="inp" type="file" name="file" accept=".json,application/json,*/*" required style={{ flex: 1 }} /><button className="btn btn-line">Subir</button></form>
          </section>
          <section className="card">
            <h2>Próximo: Dondi</h2>
            <p className="small muted" style={{ margin: 0 }}>Los comercios de Dondi se suman encima de estos, con link a su ficha. Hace falta instalar un plugin chico en Dondi.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
