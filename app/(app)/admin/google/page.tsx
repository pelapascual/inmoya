import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/server/auth';
import { gaRealtime, gaReport, googleCfg, gscQuery, gscSitemaps, gscTotals, ranges, safe, savedInspections, type GscRow, type GaRow } from '@/lib/server/google';
import { disconnectGoogle, inspectPages, saveGoogleConn, submitSitemap } from '@/lib/server/actions/google';
import { landingSitemap } from '@/components/seo/LandingPage';
import { publicProps } from '@/lib/server/listings';
import { propSlug } from '@/lib/data';
import { SITE_URL } from '@/lib/seo';
import { Cols, HBars, Kpi, delta } from '@/components/app/Charts';

export const metadata: Metadata = { title: 'Google: Search Console y Analytics' };
export const dynamic = 'force-dynamic';

const n0 = (n: number) => Math.round(n).toLocaleString('es-AR');
const pct = (n: number) => (n * 100).toFixed(1).replace('.', ',') + '%';
const pos = (n: number) => (n ? n.toFixed(1).replace('.', ',') : '–');
const short = (u: string) => decodeURI(u.replace(/^https?:\/\/[^/]+/, '') || '/');
const day = (s: string) => (s.length === 8 ? `${s.slice(6)}/${s.slice(4, 6)}` : `${s.slice(8)}/${s.slice(5, 7)}`);

const CANAL: Record<string, string> = {
  'Organic Search': 'Google y buscadores', Direct: 'Directo (escribieron la dirección)', 'Organic Social': 'Redes sociales', Referral: 'Otros sitios',
  'Paid Search': 'Google pago', 'Paid Social': 'Redes pagas', Email: 'Mail', Unassigned: 'Sin identificar', 'Organic Shopping': 'Shopping', 'Organic Video': 'Videos', Display: 'Banners', 'Cross-network': 'Varias redes', 'Paid Other': 'Pago (otros)', SMS: 'SMS',
};
const DEV: Record<string, string> = { mobile: 'Celular', desktop: 'Computadora', tablet: 'Tablet', MOBILE: 'Celular', DESKTOP: 'Computadora', TABLET: 'Tablet' };
const EVENTOS: Record<string, string> = { consulta: 'Consultas enviadas', whatsapp: 'Toques en WhatsApp', llamada: 'Toques en Llamar', consulta_temporario: 'Consultas de temporarios', compartir: 'Compartieron', app_instalada: 'Instalaron la app', alerta_precio: 'Pidieron aviso si baja' };
const VERD: Record<string, [string, string]> = { PASS: ['✓ En Google', 'ok'], PARTIAL: ['A medias', 'w'], FAIL: ['✗ No está', 'no'], NEUTRAL: ['✗ No está', 'no'], VERDICT_UNSPECIFIED: ['Sin datos', 'w'] };

function Err({ e }: { e: string }) {
  return <div className="err" role="alert" style={{ margin: 0 }}>{e}</div>;
}

function GscTable({ rows, kind }: { rows: GscRow[]; kind: 'query' | 'page' }) {
  if (!rows.length) return <p className="small muted" style={{ margin: 0 }}>Todavía no hay datos. Google tarda unos días en empezar a mostrar búsquedas.</p>;
  return (
    <div className="tbl-wrap"><table className="tbl">
      <thead><tr><th>{kind === 'query' ? 'Lo que buscaron en Google' : 'Página'}</th><th>Clics</th><th>Veces que apareció</th><th>% que tocó</th><th>Puesto</th></tr></thead>
      <tbody>{rows.map((r) => (
        <tr key={r.keys[0]}>
          <td>{kind === 'page' ? <a href={r.keys[0]} target="_blank" rel="noopener">{short(r.keys[0])}</a> : r.keys[0]}</td>
          <td><b>{n0(r.clicks)}</b></td><td>{n0(r.impressions)}</td><td>{pct(r.ctr)}</td><td>{pos(r.position)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  );
}

const bars = (rows: GaRow[] | null, map?: Record<string, string>) => (rows || []).map((r) => ({ label: map?.[r.d[0]] || r.d[0] || '(sin dato)', n: r.m[0] }));

export default async function GooglePage({ searchParams }: { searchParams: Promise<{ d?: string; ok?: string; err?: string; guia?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const days = [7, 28, 90].includes(Number(sp.d)) ? Number(sp.d) : 28;
  const c = googleCfg();
  const on = !!c.sa;
  const r = ranges(days); // Search Console: con 2 días de demora
  const ga = ranges(days, 0); // Analytics: hasta hoy

  // Todo en paralelo: si una parte falla (por ejemplo falta un permiso), el resto se muestra igual.
  const [
    [tot, eTot], [prev], [byDay], [queries], [pages], [near], [dev], [maps, eMaps],
    [gaTot, eGa], [gaPrev], [gaDay], [gaCanal], [gaCity], [gaDev], [gaPages], [gaEv], [rt],
  ] = on
    ? await Promise.all([
        safe(gscTotals(r.start, r.end)),
        safe(gscTotals(r.pStart, r.pEnd)),
        safe(gscQuery({ start: r.start, end: r.end, dims: ['date'], limit: 100 })),
        safe(gscQuery({ start: r.start, end: r.end, dims: ['query'], limit: 25 })),
        safe(gscQuery({ start: r.start, end: r.end, dims: ['page'], limit: 15 })),
        safe(gscQuery({ start: r.start, end: r.end, dims: ['query'], limit: 500 })),
        safe(gscQuery({ start: r.start, end: r.end, dims: ['device'], limit: 5 })),
        safe(gscSitemaps()),
        safe(gaReport({ start: ga.start, end: ga.end, metrics: ['totalUsers', 'sessions', 'screenPageViews', 'userEngagementDuration', 'keyEvents', 'newUsers'] })),
        safe(gaReport({ start: ga.pStart, end: ga.pEnd, metrics: ['totalUsers', 'sessions', 'screenPageViews', 'userEngagementDuration', 'keyEvents', 'newUsers'] })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['date'], metrics: ['totalUsers'], limit: 100, orderBy: 'date' })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['sessionDefaultChannelGroup'], metrics: ['sessions'], limit: 8, orderBy: 'sessions' })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['city'], metrics: ['totalUsers'], limit: 10, orderBy: 'totalUsers' })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['deviceCategory'], metrics: ['totalUsers'], limit: 4, orderBy: 'totalUsers' })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['pagePath'], metrics: ['screenPageViews'], limit: 12, orderBy: 'screenPageViews' })),
        safe(gaReport({ start: ga.start, end: ga.end, dims: ['eventName'], metrics: ['eventCount'], limit: 10, orderBy: 'eventCount', eventIn: Object.keys(EVENTOS) })),
        safe(gaRealtime()),
      ])
    : Array.from({ length: 17 }, () => [null, null] as [null, null]);

  // Búsquedas "a un paso": aparecen mucho pero en puesto 8 a 20 (segunda página). Mejorarlas trae clics rápido.
  const opps = ((near as GscRow[] | null) || []).filter((q) => q.position >= 8 && q.position <= 20 && q.impressions >= 5).sort((a, b) => b.impressions - a.impressions).slice(0, 12);
  const t = tot as Awaited<ReturnType<typeof gscTotals>> | null;
  const p = prev as typeof t;
  const g0 = (gaTot as GaRow[] | null)?.[0]?.m || [];
  const g1 = (gaPrev as GaRow[] | null)?.[0]?.m || [];
  const avgEng = g0[0] ? g0[3] / g0[0] : 0;

  // Páginas clave para revisar si Google las tiene: portada, zonas con más avisos y las propiedades más nuevas.
  const keyPages = ['/', ...landingSitemap().filter((x) => x.count > 0).sort((a, b) => b.count - a.count).slice(0, 9).map((x) => x.path), ...publicProps().slice(0, 10).map((x) => '/propiedad/' + propSlug(x))];
  const insp = savedInspections();
  const inspected = Object.values(insp).sort((a, b) => b.at - a.at).slice(0, 30);
  const okIdx = inspected.filter((i) => i.verdict === 'PASS').length;
  const q = (d: number) => `/admin/google?d=${d}`;

  const guide = (
    <ol className="g-steps">
      <li><b>Crear un proyecto en Google Cloud</b> (gratis, no pide tarjeta). Entrá a <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener noreferrer">console.cloud.google.com/projectcreate</a> con tu Gmail, poné de nombre <code>inmoya</code> y tocá <b>Crear</b>.</li>
      <li><b>Prender los 3 permisos de datos.</b> Abrí cada link, fijate que arriba diga el proyecto inmoya y tocá <b>Habilitar</b>:
        {' '}<a href="https://console.cloud.google.com/apis/library/searchconsole.googleapis.com" target="_blank" rel="noopener noreferrer">Search Console API</a> ·
        {' '}<a href="https://console.cloud.google.com/apis/library/analyticsdata.googleapis.com" target="_blank" rel="noopener noreferrer">Analytics Data API</a> ·
        {' '}<a href="https://console.cloud.google.com/apis/library/analyticsadmin.googleapis.com" target="_blank" rel="noopener noreferrer">Analytics Admin API</a>.</li>
      <li><b>Crear la cuenta robot.</b> Entrá a <a href="https://console.cloud.google.com/iam-admin/serviceaccounts/create" target="_blank" rel="noopener noreferrer">Cuentas de servicio → Crear</a>, poné de nombre <code>inmoya-estadisticas</code> y tocá <b>Crear y continuar</b> y después <b>Listo</b> (no hace falta elegir roles).</li>
      <li><b>Bajar su llave.</b> Tocá la cuenta que creaste → pestaña <b>Claves</b> → <b>Agregar clave</b> → <b>Crear clave nueva</b> → <b>JSON</b>. Se baja un archivo <code>.json</code>: subilo acá abajo. Es como una contraseña: no lo mandes por WhatsApp ni lo compartas.</li>
      <li><b>Invitarla a Search Console.</b> En <a href="https://search.google.com/search-console/users" target="_blank" rel="noopener noreferrer">Search Console → Configuración → Usuarios y permisos</a> tocá <b>Agregar usuario</b>, pegá el mail de la cuenta robot{c.sa ? <> (<code>{c.sa.client_email}</code>)</> : ' (termina en .iam.gserviceaccount.com)'} y elegí <b>Propietario</b> o <b>Completo</b>.</li>
      <li><b>Analytics.</b> Si todavía no tenés, en <a href="https://analytics.google.com/analytics/web/#/a/p/admin/createproperty" target="_blank" rel="noopener noreferrer">analytics.google.com</a> creá una propiedad <code>inmoya</code> con un flujo web para <code>{SITE_URL}</code> y copiá el <b>ID de medición</b> (empieza con <code>G-</code>) acá abajo. Después en <b>Administrar → Gestión del acceso a la propiedad</b> tocá <b>+</b>, pegá el mail de la cuenta robot y elegí <b>Lector</b>.</li>
      <li>Tocá <b>Guardar y probar</b>. Search Console muestra datos al toque; Analytics empieza a contar desde que lo prendés.</li>
    </ol>
  );

  return (
    <>
      <div className="ap-head">
        <div><h1>Google: búsquedas y visitas</h1><p>Lo que dice Google de inmoya, como Site Kit: qué buscan para llegar, en qué puesto salimos, qué páginas tiene Google y cuánta gente entra.</p></div>
        {on && <div className="row">{[7, 28, 90].map((d) => <Link key={d} href={q(d)} className="chip" aria-pressed={d === days} style={{ textDecoration: 'none' }}>{d} días</Link>)}</div>}
      </div>
      {sp.ok === 'guardado' && <div className="okmsg" role="status">Guardado. Abajo ves si cada parte quedó conectada.</div>}
      {sp.ok === 'sitemap' && <div className="okmsg" role="status">Listo, le mandamos el mapa del sitio a Google. Lo va a leer en las próximas horas.</div>}
      {sp.ok === 'indice' && <div className="okmsg" role="status">Revisamos las páginas en Google. Mirá el resultado en &quot;¿Está en Google?&quot;.</div>}
      {sp.ok === 'desconectado' && <div className="okmsg" role="status">Desconectamos Google. Analytics quedó apagado en el sitio.</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}

      <section className="card">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Conexión</h2>
          <div className="row">
            <span className={'pill' + (on && !eTot ? '' : ' w')}>{on && !eTot ? '✓' : '○'} Search Console</span>
            <span className={'pill' + (on && !eGa && c.gaMeasurement ? '' : ' w')}>{on && !eGa && c.gaMeasurement ? '✓' : '○'} Analytics</span>
            <span className={'pill' + (c.gaMeasurement ? '' : ' w')}>{c.gaMeasurement ? '✓ Etiqueta en el sitio ' + c.gaMeasurement : '○ Etiqueta de Analytics apagada'}</span>
          </div>
        </div>
        {on ? (
          <details open={!!(eTot || eGa) || sp.guia === '1'}>
            <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Ver la guía paso a paso y cambiar la conexión</summary>
            {guide}
          </details>
        ) : (
          <>
            <p style={{ margin: 0 }}>Se conecta una sola vez y queda andando. Son 7 pasos, unos 10 minutos. Si querés, te acompaño y lo hacemos juntos en tu Chrome.</p>
            {guide}
          </>
        )}
        <form action={saveGoogleConn} className="g-form">
          <label><b>1. Llave de la cuenta robot (.json)</b>{c.sa && <span className="small muted"> · cargada: {c.sa.client_email}</span>}
            <input className="inp" type="file" name="file" accept=".json,application/json" />
          </label>
          <details><summary className="small muted" style={{ cursor: 'pointer' }}>O pegá el contenido del archivo</summary><textarea className="inp" name="json" rows={4} placeholder='{"type": "service_account", ...}' /></details>
          <label><b>2. ID de medición de Analytics</b> <span className="small muted">(prende Analytics en el sitio público; los paneles no se miden)</span>
            <input className="inp" name="mid" defaultValue={c.gaMeasurement || ''} placeholder="G-XXXXXXXXXX" style={{ maxWidth: 260 }} />
          </label>
          <div className="row"><button className="btn btn-dark">Guardar y probar</button></div>
        </form>
        {on && <form action={disconnectGoogle}><button className="btn btn-line small">Desconectar Google</button></form>}
        {on && c.gscSite && <p className="small muted" style={{ margin: 0 }}>Search Console: {c.gscSite}{c.gaProperty ? ` · Analytics: propiedad ${c.gaProperty}` : ''}</p>}
      </section>

      {on && (
        <>
          <h2 className="g-sec">Búsquedas en Google <span className="small muted">(Search Console, del {day(r.start)} al {day(r.end)}: Google tarda 2 días en dar los datos)</span></h2>
          {eTot ? <Err e={eTot} /> : t && (
            <>
              <div className="kpis">
                <Kpi k="Clics desde Google" n={t.clicks} d={delta(t.clicks, p?.clicks || 0)} neg={!!p && t.clicks < p.clicks} />
                <Kpi k="Veces que aparecimos" n={t.impressions} d={delta(t.impressions, p?.impressions || 0)} neg={!!p && t.impressions < p.impressions} />
                <Kpi k="% que nos toca" n={pct(t.ctr)} />
                <Kpi k="Puesto promedio" n={pos(t.position)}>{p?.position ? <span className="small muted">antes {pos(p.position)} (más bajo es mejor)</span> : null}</Kpi>
              </div>
              <div className="two">
                <section className="card"><h2>Clics por día</h2><Cols rows={((byDay as GscRow[] | null) || []).sort((a, b) => a.keys[0].localeCompare(b.keys[0])).map((x) => ({ label: day(x.keys[0]), n: x.clicks }))} /></section>
                <section className="card"><h2>Desde qué aparato buscan</h2><HBars rows={((dev as GscRow[] | null) || []).map((x) => ({ label: DEV[x.keys[0]] || x.keys[0], n: x.clicks }))} empty="Todavía sin clics." /></section>
              </div>
              <section className="card"><h2>Qué buscan para llegar a inmoya</h2><GscTable rows={(queries as GscRow[] | null) || []} kind="query" /></section>
              <section className="card">
                <h2>A un paso de la primera página</h2>
                <p className="small muted" style={{ marginTop: 0 }}>Búsquedas donde salimos en el puesto 8 a 20. Sumar avisos de esa zona o mejorar el texto de esa página (en SEO → Texto de cada zona) es lo que más rápido trae clics.</p>
                <GscTable rows={opps} kind="query" />
              </section>
              <section className="card"><h2>Páginas que más traen gente desde Google</h2><GscTable rows={(pages as GscRow[] | null) || []} kind="page" /></section>
            </>
          )}

          <div className="halves">
            <section className="card">
              <h2>Mapa del sitio en Google</h2>
              {eMaps ? <Err e={eMaps} /> : ((maps as Awaited<ReturnType<typeof gscSitemaps>> | null) || []).length ? (
                ((maps as Awaited<ReturnType<typeof gscSitemaps>>) || []).map((m) => (
                  <p key={m.path} style={{ margin: 0 }}>
                    <b>{short(m.path)}</b>: {m.isPending ? 'Google lo está leyendo…' : `leído el ${m.lastDownloaded ? new Date(m.lastDownloaded).toLocaleDateString('es-AR') : '–'}`}
                    {m.contents?.map((x) => <span key={x.type}> · {n0(Number(x.submitted || 0))} páginas enviadas</span>)}
                    {Number(m.errors) > 0 && <span className="pill w"> {m.errors} errores</span>}
                  </p>
                ))
              ) : <p className="small muted" style={{ margin: 0 }}>Todavía no le mandamos el mapa del sitio a Google.</p>}
              <form action={submitSitemap}><button className="btn btn-dark">Mandar sitemap.xml a Google</button></form>
              <p className="small muted" style={{ margin: 0 }}>Conviene volver a mandarlo cuando entran muchas propiedades nuevas.</p>
            </section>
            <section className="card" id="indice">
              <h2>¿Está en Google?</h2>
              <p className="small muted" style={{ marginTop: 0 }}>Le preguntamos a Google, página por página, si la tiene guardada para mostrarla en las búsquedas.</p>
              <form action={inspectPages} className="row">
                {keyPages.map((u) => <input key={u} type="hidden" name="url" value={u} />)}
                <button className="btn btn-dark">{keyPages.length > 1 ? `Revisar las ${keyPages.length} páginas clave` : "Revisar la portada"}</button>
              </form>
              <form action={inspectPages} className="upd-zip-row">
                <input className="inp" name="one" placeholder={SITE_URL + '/venta/casas/godoy-cruz'} aria-label="Dirección a revisar" style={{ flex: 1, minWidth: 200 }} />
                <button className="btn btn-line">Revisar una</button>
              </form>
              {inspected.length > 0 && (
                <>
                  <p style={{ margin: 0 }}><b>{okIdx}</b> de {inspected.length} revisadas están en Google.</p>
                  <div className="tbl-wrap"><table className="tbl">
                    <thead><tr><th>Página</th><th>Estado</th><th>Qué dice Google</th></tr></thead>
                    <tbody>{inspected.map((i) => {
                      const [l, k] = VERD[i.verdict] || VERD.VERDICT_UNSPECIFIED;
                      return <tr key={i.url}><td><a href={i.url} target="_blank" rel="noopener">{short(i.url).slice(0, 60)}</a></td><td><span className={'pill' + (k === 'ok' ? '' : ' w')}>{l}</span></td><td className="small">{i.coverage}{i.lastCrawl ? ` · visitada ${new Date(i.lastCrawl).toLocaleDateString('es-AR')}` : ''}</td></tr>;
                    })}</tbody>
                  </table></div>
                </>
              )}
            </section>
          </div>

          <h2 className="g-sec">Visitas al sitio <span className="small muted">(Google Analytics, del {day(ga.start)} al {day(ga.end)})</span></h2>
          {!c.gaMeasurement && <div className="err" role="status" style={{ margin: 0 }}>Falta el ID de medición (G-…) para que Analytics empiece a contar. Cargalo arriba, en Conexión.</div>}
          {eGa ? <Err e={eGa} /> : (
            <>
              <div className="kpis">
                <Kpi k="En el sitio ahora" n={typeof rt === 'number' ? rt : '–'}><span className="small muted">últimos 30 minutos</span></Kpi>
                <Kpi k="Personas" n={g0[0] || 0} d={delta(g0[0] || 0, g1[0] || 0)} neg={(g0[0] || 0) < (g1[0] || 0)} />
                <Kpi k="Nuevas" n={g0[5] || 0} />
                <Kpi k="Visitas (sesiones)" n={g0[1] || 0} d={delta(g0[1] || 0, g1[1] || 0)} neg={(g0[1] || 0) < (g1[1] || 0)} />
                <Kpi k="Páginas vistas" n={g0[2] || 0} />
                <Kpi k="Tiempo activo por persona" n={avgEng >= 60 ? (avgEng / 60).toFixed(1).replace('.', ',') + ' min' : Math.round(avgEng) + ' s'} />
                <Kpi k="Acciones clave" n={g0[4] || 0} d={delta(g0[4] || 0, g1[4] || 0)}><span className="small muted">consultas, WhatsApp, llamadas…</span></Kpi>
              </div>
              <div className="two">
                <section className="card"><h2>Personas por día</h2><Cols rows={((gaDay as GaRow[] | null) || []).map((x) => ({ label: day(x.d[0]), n: x.m[0] }))} /></section>
                <section className="card"><h2>Por dónde llegan</h2><HBars rows={bars(gaCanal as GaRow[] | null, CANAL)} /></section>
              </div>
              <div className="halves">
                <section className="card"><h2>Desde qué ciudad</h2><HBars rows={bars(gaCity as GaRow[] | null, { '(not set)': 'Sin dato' })} /><h3 className="small muted">Aparato</h3><HBars rows={bars(gaDev as GaRow[] | null, DEV)} /></section>
                <section className="card"><h2>Lo que más hicieron</h2><HBars rows={bars(gaEv as GaRow[] | null, EVENTOS)} empty="Todavía no hay acciones. Se cuentan desde que se prendió Analytics." /><h3 className="small muted">Páginas más vistas</h3><HBars rows={bars(gaPages as GaRow[] | null)} /></section>
              </div>
            </>
          )}
          <p className="small muted">Los datos se guardan una hora para que la página abra rápido. Analytics usa cookies de Google en el sitio público (sin publicidad ni señales de Google); la medición propia de <Link href="/admin/analitica">Analítica del sitio</Link> sigue andando igual, sin cookies.</p>
        </>
      )}
    </>
  );
}
