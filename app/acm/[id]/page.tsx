import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/server/db';
import { businessOf, currentUser } from '@/lib/server/auth';
import { PUBLIC_OFFSET, parseJSON, type ListingRow } from '@/lib/server/listings';
import { buildAcm } from '@/lib/server/acm';
import { ZONES, fmtC } from '@/lib/data';
import { tipoDef } from '@/lib/tipos';
import { PrintButton } from '@/components/PrintButton';
import type { Currency } from '@/lib/types';
import './acm.css';

export const metadata: Metadata = { title: 'Asistente de tasación', robots: { index: false } };
export const dynamic = 'force-dynamic';

const zn = (z: string) => ZONES.find((x) => x.id === z)?.name ?? z;
const fd = (ts: number | null | undefined) => (ts ? new Date(ts).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : '-');
const pct = (x: number, d = 0) => (x * 100).toLocaleString('es-AR', { maximumFractionDigits: d });
const DISCLAIMER = 'Documento informativo de análisis comparativo de mercado (ACM). No constituye una tasación, valuación ni dictamen pericial, ni sustituye la intervención de un corredor inmobiliario matriculado. Los precios analizados son valores de publicación en inmoya, no de cierre.';
const HEAT = ['#2e9e6b', '#8cc56b', '#f2c94c', '#f2994a', '#e0533d'];

export default async function Acm({ params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) redirect('/entrar');
  const id = Number((await params).id);
  const l = db().prepare('SELECT * FROM listings WHERE id = ?').get(id) as ListingRow | undefined;
  if (!l) notFound();
  if (u.role !== 'admin' && businessOf(u.id)?.id !== l.business_id) notFound();
  const biz = db().prepare('SELECT name FROM businesses WHERE id = ?').get(l.business_id) as { name: string } | undefined;
  const a = buildAcm(l);
  const cur = l.currency as Currency;
  const $ = (v: number) => fmtC(v, cur);
  const per = l.op === 'alquiler' ? '/mes' : l.op === 'temporario' ? '/noche' : '';
  const td = tipoDef(l.tipo);
  const opTxt = l.op === 'venta' ? 'en venta' : l.op === 'alquiler' ? 'en alquiler' : 'temporario';
  const title = `${td.plural.charAt(0).toUpperCase() + td.plural.slice(1)} ${opTxt}`;
  const photo = parseJSON<string[]>(l.photos, [])[0];
  const s = a.stats;
  const pos = !s.n ? 'sin datos' : s.vsAvg > 0.1 ? 'arriba' : s.vsAvg < -0.1 ? 'abajo' : 'alineada';
  const resumen = !s.n
    ? `Todavía no hay avisos parecidos suficientes en inmoya para comparar ${td.plural} ${opTxt} en ${zn(l.zona)}. El informe se completa solo a medida que se publican más.`
    : `Las ${s.n} publicaciones parecidas en inmoya promedian ${$(s.avg)}${per}. ${pos === 'alineada' ? `A ${$(l.price)}, la propiedad está en línea con el promedio.` : pos === 'arriba' ? `A ${$(l.price)}, la propiedad está ${pct(Math.abs(s.vsAvg))} % arriba del promedio: si no recibe consultas, conviene revisar el precio.` : `A ${$(l.price)}, la propiedad está ${pct(Math.abs(s.vsAvg))} % abajo del promedio: tiene margen para destacarse por precio.`} La franja donde se publica la mitad de las parecidas va de ${$(s.p25)} a ${$(s.p75)}. Publicada hace ${a.days} días.`;
  const conf = { alta: 'Alta', media: 'Media', baja: 'Baja' }[a.confidence];
  const range = Math.max(1, s.max - s.min);
  const at = (v: number) => `${Math.min(100, Math.max(0, ((v - s.min) / range) * 100))}%`;
  const contact = a.visits.wa + a.visits.tel + a.visits.leads + a.visits.visita;
  const rate = a.visits.views ? contact / a.visits.views : 0;

  // Mapa: teselas de OpenStreetMap (zoom 15) centradas en la propiedad, con las celdas encima.
  const Z = 15, W = 720, H = 440, T = 256;
  const lon2x = (lon: number) => ((lon + 180) / 360) * T * 2 ** Z;
  const lat2y = (lat: number) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * T * 2 ** Z; };
  const geo = !!(l.lat && l.lon);
  const cx = geo ? lon2x(l.lon!) : 0, cy = geo ? lat2y(l.lat!) : 0;
  const left = cx - W / 2, top = cy - H / 2;
  const mpp = geo ? (156543.03392 * Math.cos((l.lat! * Math.PI) / 180)) / 2 ** Z : 1;
  const cellPx = a.cellM / mpp;
  const tiles: { x: number; y: number }[] = [];
  if (geo) for (let x = Math.floor(left / T); x <= Math.floor((left + W) / T); x++) for (let y = Math.floor(top / T); y <= Math.floor((top + H) / T); y++) tiles.push({ x, y });
  const hv = a.heat.map((h) => h.med).sort((x, y) => x - y);
  const bucket = (v: number) => (hv.length < 2 ? 2 : Math.min(4, Math.floor((hv.indexOf(v) / hv.length) * 5)));
  const zoneMed = a.zones.find((z) => z.zona === l.zona)?.med ?? 0;
  const maxDaily = Math.max(1, ...a.visits.daily.map((d) => d.v));
  const trendMax = Math.max(1, ...a.trend.map((x) => x.med)), trendMin = Math.min(...a.trend.map((x) => x.med), trendMax);

  return (
    <main className="acm">
      <div className="acm-bar no-print">
        <a href={u.role === 'admin' ? `/admin/propiedades/${l.id}` : `/panel/propiedades/${l.id}`}>← Volver al aviso</a>
        <PrintButton />
      </div>

      <header className="acm-head">
        <div>
          <div className="acm-brand">inmo<b>ya</b> · Asistente de tasación</div>
          <h1>Análisis comparativo de mercado</h1>
          <p>Propiedad INY-{1000 + PUBLIC_OFFSET + l.id} · emitido para {biz?.name ?? 'el negocio'}</p>
        </div>
        <div className="acm-date"><small>Fecha de emisión</small><b>{fd(a.t)}</b></div>
      </header>

      <section className="acm-sec">
        <h2><span>1</span> Análisis comparativo</h2>
        <div className="acm-prop">
          {photo ? <img src={photo + '-800.webp'} alt="" /> : <div className="acm-nophoto" />}
          <dl>
            <dt className="t">{title}</dt>
            <dt>Dirección</dt><dd>{[l.calle, l.barrio, zn(l.zona)].filter(Boolean).join(', ')}</dd>
            <dt>Precio publicado</dt><dd><b>{$(l.price)}{per}</b></dd>
            <dt>Superficie</dt><dd>{l.m2 || '-'} m² / {l.m2t || '-'} m²</dd>
            <dt>Alta / última modificación</dt><dd>{fd(l.published_at ?? l.created_at)} / {fd(l.updated_at)}</dd>
          </dl>
        </div>
        <div className="acm-card">
          <div className="acm-row"><h3>Resumen de mercado</h3><span className={`acm-conf c-${a.confidence}`}>Confianza {conf} · {s.n} comparables</span></div>
          <p>{resumen}</p>
        </div>
        {s.n > 0 && (
          <div className="acm-kpis">
            <div><small>Valor promedio de mercado</small><b>{$(s.avg)}</b></div>
            <div><small>Promedio por m²</small><b>{s.perM2 ? $(s.perM2) : '-'}</b></div>
            <div><small>Máximo de la muestra</small><b>{$(s.max)}</b></div>
            <div><small>Mínimo de la muestra</small><b>{$(s.min)}</b></div>
          </div>
        )}
        <div className="acm-card">
          <h3>Criterio del análisis</h3>
          <ul>
            <li>{td.name} {opTxt}, publicadas en {cur === 'USD' ? 'dólares' : 'pesos'}, dadas de alta o actualizadas en el último año (activas y dadas de baja).</li>
            <li>{a.scope === 'radio' ? `Dentro de un radio de ${(a.radio / 1000).toLocaleString('es-AR')} km de la propiedad.` : `En la misma zona (${zn(l.zona)})${geo ? ', porque en el radio de 1,5 km no había suficientes' : ''}.`}</li>
            <li>Precio entre {$(l.price * 0.6)} y {$(l.price * 1.4)} (±40 %).</li>
            {l.m2 > 0 && <li>Superficie cubierta ±{a.strict ? 10 : 25} % de {l.m2} m²{l.m2t ? `; total ±${a.strict ? 20 : 35} % de ${l.m2t} m²` : ''}.</li>}
            {a.strict && l.cochera > 0 && <li>Que tengan cochera.</li>}
          </ul>
          <table className="acm-mini"><tbody>
            <tr><td>Encontradas en el área</td><td>{a.found}</td></tr>
            <tr><td>Analizadas para el promedio</td><td>{s.n}</td></tr>
            <tr><td>Descartadas por precio atípico</td><td>{a.outliers}</td></tr>
          </tbody></table>
        </div>
        {s.n > 0 && <>
          <div className="acm-kpis three">
            <div><small>vs. promedio</small><b>{s.vsAvg >= 0 ? '+' : '-'}{pct(Math.abs(s.vsAvg))} %</b><span>{pos === 'alineada' ? 'Alineada al mercado' : pos === 'arriba' ? 'Por encima del mercado' : 'Por debajo del mercado'}</span></div>
            <div><small>Percentil de precio</small><b>{pct(s.percentile / 100, 1)} %</b><span>de las parecidas son más baratas</span></div>
            <div><small>Variación de precios</small><b>{s.cv < 0.1 ? 'Baja' : s.cv < 0.25 ? 'Moderada' : 'Alta'}</b><span>Rondan ±{pct(s.cv, 1)} % del promedio</span></div>
          </div>
          <div className="acm-card">
            <div className="acm-row"><h3>Rango sugerido de publicación</h3><b>{$(s.p25)} — {$(s.p75)}</b></div>
            <p className="small">La mitad de las propiedades parecidas se publica dentro de este rango.</p>
            <div className="acm-range">
              <span className="band" style={{ left: at(s.p25), width: `calc(${at(s.p75)} - ${at(s.p25)})` }} />
              <span className="mk avg" style={{ left: at(s.avg) }} title="Promedio" />
              <span className="mk me" style={{ left: at(l.price) }} title="Esta propiedad" />
            </div>
            <div className="acm-row small"><span>{$(s.min)}</span><span>{$(s.max)}</span></div>
            <p className="small"><i className="dot band" /> Franja sugerida · <i className="dot me" /> Publicada: {$(l.price)} · <i className="dot avg" /> Promedio: {$(s.avg)}</p>
          </div>
        </>}
      </section>

      <section className="acm-sec">
        <h2><span>2</span> Mapa de la zona</h2>
        {geo && a.heat.length >= 2 ? (
          <div className="acm-card">
            <p className="small">Mediana de lo publicado por celda de {a.cellM} m alrededor de la propiedad (mismo tipo y operación, último año, sin acotar por precio). Las celdas con menos de 2 publicaciones no se pintan.</p>
            <div className="acm-map" style={{ width: W, height: H }}>
              {tiles.map((t) => <img key={t.x + '_' + t.y} alt="" src={`https://tile.openstreetmap.org/${Z}/${t.x}/${t.y}.png`} style={{ left: t.x * T - left, top: t.y * T - top }} />)}
              {a.heat.map((h) => (
                <span key={h.dx + '_' + h.dy} className="cell" title={`${$(h.med)} · ${h.n} avisos`}
                  style={{ left: W / 2 + h.dx * cellPx, top: H / 2 + h.dy * cellPx, width: cellPx, height: cellPx, background: HEAT[bucket(h.med)] }} />
              ))}
              <span className="ring" style={{ width: (2 * a.radio) / mpp, height: (2 * a.radio) / mpp }} />
              <span className="me-dot" />
              <small className="attr">© OpenStreetMap</small>
            </div>
            <p className="small">{HEAT.map((c, i) => <span key={c}><i className="dot" style={{ background: c }} /> {['más barato', '', 'medio', '', 'más caro'][i]} </span>)}</p>
          </div>
        ) : (
          <div className="acm-card">
            <p className="small">{geo ? 'Todavía hay pocas publicaciones ubicadas en el mapa cerca de esta propiedad.' : 'La propiedad no tiene la ubicación marcada en el mapa.'} Comparamos con la mediana de cada zona ({td.plural} {opTxt}, último año).</p>
            {a.zones.length ? a.zones.slice(0, 10).map((z) => (
              <div className="acm-zbar" key={z.zona}>
                <span className={z.zona === l.zona ? 'me' : ''}>{zn(z.zona)}</span>
                <div><i style={{ width: `${(z.med / a.zones[0].med) * 100}%` }} /></div>
                <b>{$(z.med)}</b><small>{z.n} avisos</small>
              </div>
            )) : <p className="small muted">Sin datos suficientes todavía.</p>}
            {zoneMed > 0 && <p className="small"><b>Esta publicación: {$(l.price)}</b> · {l.price >= zoneMed ? '+' : '-'}{pct(Math.abs(l.price - zoneMed) / zoneMed, 1)} % respecto de la mediana de {zn(l.zona)} ({$(zoneMed)}).</p>}
          </div>
        )}
      </section>

      <section className="acm-sec">
        <h2><span>3</span> Estadísticas de visitas</h2>
        <p className="small">Actividad registrada en el aviso, último mes.</p>
        <div className="acm-kpis">
          <div><small>Visitas</small><b>{a.visits.views}</b></div>
          <div><small>WhatsApp</small><b>{a.visits.wa}</b></div>
          <div><small>Llamadas y consultas</small><b>{a.visits.tel + a.visits.leads}</b></div>
          <div><small>Pidieron visita</small><b>{a.visits.visita}</b></div>
        </div>
        <div className="acm-card">
          <div className="acm-row"><h3>Embudo de contacto</h3><span>Tasa de contacto <b>{pct(rate, 1)} %</b> ({contact} de {a.visits.views} visitas)</span></div>
          <p className="small">{a.visits.views < 20 ? 'Todavía hay pocas visitas para sacar conclusiones.' : rate < 0.02 ? 'Interés bajo: revisar precio y fotos.' : rate < 0.05 ? 'Interés normal.' : 'Interés alto: el aviso convierte bien.'} También la guardaron como favorita {a.visits.favs} {a.visits.favs === 1 ? 'vez' : 'veces'}.</p>
          <div className="acm-funnel">
            <div style={{ width: '100%' }}>Visitas · {a.visits.views}</div>
            <div style={{ width: `${a.visits.views ? Math.max(8, (contact / a.visits.views) * 100) : 8}%` }}>Contactos · {contact}</div>
          </div>
          {a.visits.daily.length > 0 && (
            <svg className="acm-chart" viewBox="0 0 300 80" preserveAspectRatio="none" aria-label="Visitas por día">
              {Array.from({ length: 30 }, (_, d) => { const r = a.visits.daily.find((x) => x.d === d); const h = r ? (r.v / maxDaily) * 70 : 0; return <g key={d}><rect x={d * 10 + 1} y={78 - h} width={8} height={h} fill="#13212C" />{r && r.c > 0 && <rect x={d * 10 + 1} y={78 - (r.c / maxDaily) * 70} width={8} height={(r.c / maxDaily) * 70} fill="#5EE0B5" />}</g>; })}
            </svg>
          )}
        </div>
      </section>

      <section className="acm-sec">
        <h2><span>4</span> Valores históricos</h2>
        <div className="acm-card">
          <h3>Precio de esta publicación</h3>
          {a.own.length > 1 ? (
            <ul>{a.own.map((p, i) => <li key={i}>{fd(p.ts)}: <b>{$(p.price)}</b>{i > 0 ? ` (${p.price >= a.own[i - 1].price ? '+' : '-'}${pct(Math.abs(p.price - a.own[i - 1].price) / a.own[i - 1].price, 1)} %)` : ''}</li>)}</ul>
          ) : <p className="small">La publicación no registra cambios de precio.</p>}
        </div>
        <div className="acm-card">
          <h3>Evolución de las parecidas (mediana por mes)</h3>
          {a.trend.length > 1 ? (
            <>
              <svg className="acm-chart" viewBox="0 0 300 100" preserveAspectRatio="none">
                <polyline fill="none" stroke="#13212C" strokeWidth="2" points={a.trend.map((x, i) => `${(i / (a.trend.length - 1)) * 300},${95 - ((x.med - trendMin) / Math.max(1, trendMax - trendMin)) * 85}`).join(' ')} />
              </svg>
              <div className="acm-row small"><span>{a.trend[0].m}: {$(a.trend[0].med)}</span><span>{a.trend[a.trend.length - 1].m}: {$(a.trend[a.trend.length - 1].med)}</span></div>
              <p className="small">Variación en el período: <b>{pct((a.trend[a.trend.length - 1].med - a.trend[0].med) / a.trend[0].med, 1)} %</b>.</p>
            </>
          ) : <p className="small">Todavía no hay historia suficiente de las parecidas.</p>}
        </div>
      </section>

      <section className="acm-sec">
        <h2><span>5</span> Propiedades comparables analizadas</h2>
        {a.comps.length ? (
          <table className="acm-tbl">
            <thead><tr><th>Publica</th><th>Barrio</th><th>Estado</th><th>Precio</th><th>m² cub.</th><th>m² tot.</th><th>Cochera</th>{a.scope === 'radio' && <th>Distancia</th>}<th>Alta</th><th>Baja</th></tr></thead>
            <tbody>{a.comps.map((c) => (
              <tr key={(c.archived ? 'a' : 'l') + c.id}>
                <td>{c.biz}</td><td>{c.barrio || zn(c.zona)}</td>
                <td>{c.status === 'activa' || c.status === 'reservada' ? 'Activa' : 'Baja'}</td>
                <td><b>{$(c.price)}</b></td><td>{c.m2 || '-'}</td><td>{c.m2t || '-'}</td><td>{c.cochera ? 'Sí' : 'No'}</td>
                {a.scope === 'radio' && <td>{c.dist != null ? `${(c.dist / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} km` : '-'}</td>}
                <td>{fd(c.created)}</td><td>{c.until ? fd(c.until) : '-'}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="small">Sin comparables por ahora.</p>}
      </section>

      <footer className="acm-foot">
        <p><b>Alcance y limitaciones.</b> {DISCLAIMER} Los datos dependen de lo que cargan los negocios en inmoya y pueden tener errores.</p>
        <p>Análisis elaborado por inmoya · {fd(a.t)}</p>
      </footer>
    </main>
  );
}
