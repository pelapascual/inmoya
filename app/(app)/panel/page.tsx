import { freeCap, launch } from '@/lib/server/launch';
import { ConfirmDelete } from '@/components/app/ConfirmDelete';
import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db, getSetting, now } from '@/lib/server/db';
import { PUBLIC_OFFSET, parseJSON, quality, type ListingRow } from '@/lib/server/listings';
import { kpis, perListing } from '@/lib/server/stats';
import { bulkStatus, bumpAction, featureListing, setStatus } from '@/lib/server/actions/panel';
import { bumpBalance, bumpWaits } from '@/lib/server/bumps';
import { Kpi, delta } from '@/components/app/Charts';
import { Thumb } from '@/components/app/Thumb';
import { DEFAULT_PLANS, STATUS_LABEL, type Plan } from '@/lib/plans';
import { fmtC, propSlug, zoneName } from '@/lib/data';
import type { MediaLink, Prop, ZoneId } from '@/lib/types';
import { parseMedia } from '@/lib/media';
import { AppCard } from '@/components/pwa/InstallApp';
import { gestionState } from '@/lib/server/gestion';
import { PanelGestionOffer } from '@/components/gestion/Promo';
import { activateTrial, hideGestionOffer, matchTenant, subscribeGestion } from '@/lib/server/actions/gestion';
import { gestionPrice, prices } from '@/lib/server/billing';
import { ivaLabel } from '@/lib/server/payconf';
import { PushButton } from '@/components/pwa/PushButton';

const TABS = [['todas', 'Todas'], ['venta', 'Venta'], ['alquiler', 'Alquiler'], ['otras', 'Pausadas y borradores']] as const;
const OK: Record<string, string> = {
  publicada: '¡Publicada! Ya aparece en el buscador.',
  revision: 'Enviada a revisión. El equipo de inmoya la aprueba en el día; si verificás tu negocio, las próximas salen al instante.',
  guardada: 'Guardada como borrador.',
  pausadas: 'Listo, pausamos las que elegiste. No se ven en el sitio hasta que las vuelvas a publicar.',
  activadas: 'Listo, volvieron a estar publicadas.',
  borrada: 'Listo, borramos la propiedad.',
  borradas: 'Listo, borramos las que elegiste.',
  destacada: 'Destacada por 7 días: sale en la franja de Destacados de la portada y con la marca Destacada.',
  'sin-destacados': 'Destacar no está disponible.',
  subida: 'Listo, la subiste: ya aparece primera en "Más nuevas".',
  'sin-refresh': 'Te quedaste sin refresh este mes. Podés comprar un pack en Pagos o esperar al mes que viene.',
  espera: 'Esa propiedad ya la subiste hace poco. Probá más tarde.',
  'no-activa': 'Solo se pueden subir las propiedades publicadas.',
  impago: 'Ese aviso está en pausa porque no entró el pago del plan. Vuelve solo apenas pagues en Pagos.',
  limite: 'Llegaste al máximo de publicadas de tu plan. Pausá otra, pasate a Pro o publicala como aviso suelto en Pagos.',
};
const pillCls = (s: string) => (s === 'activa' ? 'pill' : s === 'revision' || s === 'reservada' ? 'pill w' : s === 'rechazada' ? 'pill b' : 'pill n');

export default async function PanelHome({ searchParams }: { searchParams: Promise<{ f?: string; ok?: string; bienvenida?: string; l?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness();
  const ges = gestionState(biz);
  const all = db().prepare('SELECT * FROM listings WHERE business_id = ? ORDER BY updated_at DESC').all(biz.id) as unknown as ListingRow[];
  const f = sp.f ?? 'todas';
  const list = all.filter((l) => (f === 'todas' ? true : f === 'otras' ? !['activa', 'reservada'].includes(l.status) : l.op === f));
  const k7 = kpis({ biz: biz.id, days: 7 });
  const views = perListing(biz.id, 30);
  const leadsBy = new Map(
    (db().prepare('SELECT listing_id, COUNT(*) n FROM leads WHERE business_id = ? GROUP BY listing_id').all(biz.id) as { listing_id: number; n: number }[]).map((r) => [r.listing_id, r.n]),
  );
  const newLeads = (db().prepare("SELECT COUNT(*) n FROM leads WHERE business_id = ? AND status = 'nueva'").get(biz.id) as { n: number }).n;
  const plan = getSetting<Plan[]>('plans', DEFAULT_PLANS).find((p) => p.id === biz.plan) ?? DEFAULT_PLANS[0];
  const month = new Date().toISOString().slice(0, 7);
  const st = parseJSON<{ featMonth?: string; featUsed?: number; gesOffer?: string }>(biz.settings, {});
  const featUsed = st.featMonth === month ? st.featUsed ?? 0 : 0;
  const bal = bumpBalance(biz);
  const waits = bumpWaits(biz.id);
  const until = (ms: number) => new Date(ms).toLocaleString('es-AR', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Mendoza' });
  const active = all.filter((l) => l.status === 'activa').length;
  const todo = [
    { done: all.length > 0, t: 'Cargá tu primera propiedad', d: 'Con fotos y precio. Tarda 2 minutos.', href: '/panel/propiedades/nueva' },
    { done: !!biz.whatsapp, t: 'Poné tu WhatsApp', d: 'Ahí te escriben los interesados.', href: '/panel/negocio' },
    { done: !!biz.cuit, t: 'Verificá tu negocio', d: 'CUIT y matrícula: te da el sello y saca el límite de 5 avisos.', href: '/panel/negocio' },
    ...(biz.import_off ? [] : [{ done: all.some((l) => l.source !== 'manual'), t: 'Traé tus propiedades', d: 'Desde una planilla, tu sistema o el link de otro portal.', href: '/panel/importar' }]),
    { done: !!biz.instagram, t: 'Vinculá Instagram', d: 'Aparece en tus fichas y suma visitas.', href: '/panel/redes' },
  ];
  const doneN = todo.filter((t) => t.done).length;

  return (
    <>
      <div className="ap-head">
        <div>
          <h1>{sp.bienvenida ? `¡Listo, ${biz.name}! Ya podés publicar.` : 'Tus propiedades'}</h1>
          <p>Cargá, editá, pausá y subí al principio. Todo lo que publicás aparece al instante en el buscador.</p>
        </div>
        <Link href="/panel/propiedades/nueva" className="btn btn-primary">+ Cargar propiedad</Link>
      </div>
      {sp.ok === 'alquilada' && (() => {
        const lid = Number(sp.l) || 0;
        const leads = ges.active && lid ? (db().prepare("SELECT id, name, contact FROM leads WHERE business_id = ? AND listing_id = ? ORDER BY CASE status WHEN 'respondida' THEN 0 WHEN 'nueva' THEN 1 ELSE 2 END, ts DESC LIMIT 6").all(biz.id, lid) as { id: number; name: string; contact: string }[]) : [];
        if (!ges.active) return (
          <div className="okmsg row sb" role="status">
            <span>¡Alquilada! Con inmoya Gestión llevás los cobros, aumentos e impuestos de este alquiler, y el inquilino carga sus datos y su garante desde un link.</span>
            <a className="btn sm btn-primary" href="/gestion/activar">Conocé Gestión</a>
          </div>
        );
        return (
          <section className="okmsg ges-match" role="status">
            <b>¡Alquilada! ¿A quién se la alquilaste?</b>
            <span className="small">Elegí la consulta: armamos la propiedad, el inquilino y el contrato en inmoya Gestión, y le mandamos por WhatsApp el link para que cargue sus datos y los de su garante.</span>
            {leads.length > 0 && (
              <ul>
                {leads.map((x) => (
                  <li key={x.id}>
                    <span><b>{x.name}</b> <span className="small muted">{x.contact}</span></span>
                    <form action={matchTenant}><input type="hidden" name="listing" value={lid} /><input type="hidden" name="lead" value={x.id} /><button className="btn btn-primary sm">{x.contact.includes('@') ? 'Alquiló: mandarle el link por mail' : 'Alquiló: mandarle el link'}</button></form>
                  </li>
                ))}
              </ul>
            )}
            <a className="btn sm btn-line" href={`/gestion/contratos/nuevo?listing=${lid || ''}`}>{leads.length ? 'Fue otra persona: cargar a mano' : 'Pasar a Gestión'}</a>
          </section>
        );
      })()}
      {sp.ok && OK[sp.ok] && <div className={['limite', 'impago', 'sin-destacados', 'sin-refresh', 'espera', 'no-activa'].includes(sp.ok) ? 'err' : 'okmsg'} role="status">{OK[sp.ok]}</div>}
      {!ges.active && st.gesOffer !== 'oculta' && (
        <PanelGestionOffer price={gestionPrice()} iva={ivaLabel()} trial={prices().gestion_trial || 30} canTrial={!ges.status} onTrial={activateTrial} onBuy={subscribeGestion} onHide={hideGestionOffer} />
      )}
      <AppCard />
      <div className="row" style={{ alignItems: 'center', gap: 10 }}><PushButton kind="negocio" className="btn btn-line sm" label="Avisarme cada consulta en este dispositivo" /></div>

      {doneN < todo.length && (
        <section className="card welcome" aria-label="Primeros pasos">
          <div className="row sb"><h2>Completá cuando quieras</h2><span className="small muted">{doneN} de {todo.length}</span></div>
          <div className="bar"><i style={{ width: `${(doneN / todo.length) * 100}%` }} /></div>
          <div>
            {todo.map((t) => (
              <div className="tg" key={t.t}>
                <span><b>{t.t}</b><br /><span className="small muted">{t.d}</span></span>
                {t.done ? <span className="pill">Hecho</span> : <Link href={t.href} className="btn sm btn-mint">Hacer</Link>}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="kpis">
        <Kpi k="Publicadas" n={active}><span className="small muted">{plan.limit == null ? `Ilimitadas en ${plan.name}` : (() => { const lim = Math.max(plan.limit, plan.price ? 0 : freeCap(biz.kind)); return `de ${biz.verified ? lim : Math.min(lim, 5)} en tu plan${!plan.price && lim ? ' (gratis)' : ''}`; })()}</span></Kpi>
        <Kpi k="Visitas a tus fichas, 7 días" n={k7.views} d={delta(k7.views, k7.prevViews)} />
        <Kpi k="Consultas nuevas" n={newLeads}><Link href="/panel/consultas" className="small">Ver bandeja</Link></Kpi>
        {launch().biz_feature && <Kpi k="Destacados del mes" n={<>{featUsed} <span className="small muted">/ {plan.featured}</span></>}>
          <div className="bar"><i style={{ width: `${plan.featured ? (featUsed / plan.featured) * 100 : 0}%` }} /></div>
        </Kpi>}
        <Kpi k="Refresh disponibles" n={bal.total}>
          <span className="small muted">{bal.included ? `${bal.leftPlan} de ${bal.included} del plan este mes` : 'Tu plan no trae refresh'}{bal.extra ? ` + ${bal.extra} comprados` : ''} · <Link href="/panel/pagos#refresh">Comprar más</Link></span>
        </Kpi>
      </div>

      <section className="card">
        <div className="row" role="group" aria-label="Filtrar">
          {TABS.map(([id, l]) => (
            <Link key={id} href={id === 'todas' ? '/panel' : `/panel?f=${id}`} className="chip" aria-pressed={f === id} style={{ textDecoration: 'none' }}>{l}</Link>
          ))}
        </div>
        {list.length === 0 ? (
          <div className="empty">
            <strong>{all.length ? 'Nada por acá' : 'Todavía no cargaste propiedades'}</strong>
            <span>{biz.import_off ? 'Cargala a mano: tarda 2 minutos.' : 'Cargala a mano o traelas todas juntas desde una planilla o tu sistema.'}</span>
            <div className="row" style={{ justifyContent: 'center' }}>
              <Link href="/panel/propiedades/nueva" className="btn btn-primary">Cargar propiedad</Link>
              {!biz.import_off && <Link href="/panel/importar" className="btn btn-line">Importar</Link>}
            </div>
          </div>
        ) : (
          <div className="tbl-wrap">
            <form id="lote" action={bulkStatus} className="row lote-bar" style={{ gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
              <span className="small">Con las que tildes:</span>
              <button className="btn sm btn-line" name="to" value="pausada">Pausar</button>
              <button className="btn sm btn-line" name="to" value="activa">Volver a publicar</button>
              <ConfirmDelete label="Borrar" ask="¿Borrar las tildadas para siempre? No se puede deshacer." />
              <span className="tiny muted">Pausada no se ve en el sitio y no cuenta para tu plan.</span>
            </form>
            <table className="tbl">
              <thead><tr><th style={{ width: 28 }}><span className="sr-only">Elegir</span></th><th>Propiedad</th><th>Precio</th><th>Estado</th><th>Calidad</th><th>Visitas 30 d</th><th>Consultas</th><th>Acciones</th></tr></thead>
              <tbody>
                {list.map((l) => {
                  const photos = parseJSON<string[]>(l.photos, []);
                  const media = parseJSON<MediaLink[]>(l.media, []);
                  const q = quality(l);
                  const feat = l.featured_until && l.featured_until > now();
                  const slug = propSlug({ id: PUBLIC_OFFSET + l.id, tipo: l.tipo, dorms: l.dorms, m2: l.m2, m2t: l.m2t, attrs: {}, barrio: l.barrio || zoneName(l.zona as ZoneId) } as Prop);
                  return (
                    <tr key={l.id}>
                      <td><input type="checkbox" form="lote" name="ids" value={l.id} aria-label="Elegir esta propiedad" /></td>
                      <td>
                        <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
                          <Thumb photo={photos[0]} zona={l.zona} />
                          <div style={{ minWidth: 0 }}>
                            <Link href={`/panel/propiedades/${l.id}`} style={{ color: 'var(--text)', fontWeight: 700, textDecoration: 'none' }}>
                              {l.title || `${l.tipo === 'Depto' ? 'Departamento' : l.tipo} de ${l.dorms} dorm.`}
                            </Link>
                            <div className="small muted">{l.op === 'venta' ? 'Venta' : 'Alquiler'} · {l.barrio || zoneName(l.zona as ZoneId)}</div>
                            <div className="row" style={{ gap: 4, marginTop: 3 }}>
                              {feat && <span className="pill m">Destacada</span>}
                              {media.map((m, i) => <span key={i} className="pill n" style={{ fontSize: 11 }}>{parseMedia(m.url).label}</span>)}
                              {l.instagram && <span className="pill n" style={{ fontSize: 11 }}>Instagram</span>}
                              {l.photos_held && l.photos_held !== '[]' && <Link href={`/panel/propiedades/${l.id}`} className="pill w" style={{ fontSize: 11, textDecoration: 'none' }} title="Fotos importadas de otro portal: revisalas antes de publicarlas">Fotos en pausa</Link>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{l.price ? fmtC(l.price, l.op === 'venta' ? 'USD' : 'ARS') + (l.op === 'alquiler' ? '/mes' : l.op === 'temporario' ? '/noche' : '') : '—'}</td>
                      <td>
                        <span className={pillCls(l.status)}>{STATUS_LABEL[l.status] ?? l.status}</span>
                        {l.reject_reason && <div className="tiny" style={{ color: 'var(--sun-d)', maxWidth: 180 }}>{l.reject_reason}</div>}
                      </td>
                      <td><div className="score" style={{ minWidth: 90 }}><div className="bar"><i style={{ width: q + '%', background: q > 75 ? 'var(--green)' : q > 50 ? 'var(--gold)' : 'var(--sun)' }} /></div><b className="small">{q}</b></div></td>
                      <td>{(views.get(l.id) ?? 0).toLocaleString('es-AR')}</td>
                      <td>{leadsBy.get(l.id) ?? 0}</td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          <Link href={`/panel/propiedades/${l.id}`} className="btn sm btn-line">Editar</Link>
                          <Link href={`/panel/propiedades/${l.id}/posteo`} className="btn sm btn-line" title="Crear posteo para Instagram">Posteo</Link>
                          {launch().biz_feature && l.status === 'activa' && !feat && plan.featured > featUsed && (
                            <form action={featureListing}><input type="hidden" name="id" value={l.id} /><button className="btn sm btn-mint">Destacar</button></form>
                          )}
                          {['activa', 'reservada'].includes(l.status) && (waits.has(l.id) ? (
                            <span className="btn sm btn-line" aria-disabled="true" title="Ya la subiste hace poco" style={{ opacity: 0.6, cursor: 'default' }}>Subida · otra vez {until(waits.get(l.id)!)}</span>
                          ) : bal.total > 0 ? (
                            <form action={bumpAction}><input type="hidden" name="id" value={l.id} /><button className="btn sm btn-primary" title="Usa 1 refresh: la propiedad vuelve arriba en Más nuevas">↑ Subir</button></form>
                          ) : (
                            <Link href="/panel/pagos#refresh" className="btn sm btn-line" title="No te quedan refresh este mes">↑ Subir</Link>
                          ))}
                          {['activa', 'reservada'].includes(l.status) && <a className="btn sm btn-line" href={`/propiedad/${slug}`} target="_blank" rel="noopener">Ver</a>}
                          <a className="btn sm btn-line" href={`/acm/${l.id}`} target="_blank" rel="noopener" title="Asistente de tasación (PDF)">📄</a>
                          <form action={setStatus} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                            <input type="hidden" name="id" value={l.id} />
                            <select name="to" className="inp" aria-label="Cambiar estado" style={{ minHeight: 36, padding: '4px 8px', fontSize: 13, width: 'auto' }} defaultValue="">
                              <option value="" disabled>Más…</option>
                              {l.status === 'activa' && <option value="pausada">Pausar</option>}
                              {l.status === 'activa' && <option value="reservada">Marcar reservada</option>}
                              {['pausada', 'reservada'].includes(l.status) && <option value="activa">Volver a publicar</option>}
                              {['activa', 'reservada', 'pausada'].includes(l.status) && <option value="vendida">Vendida o alquilada</option>}
                            </select>
                            <button className="btn sm btn-line" aria-label="Aplicar">OK</button>
                          </form>
                          <form action={setStatus}><input type="hidden" name="id" value={l.id} /><ConfirmDelete label="" ask="¿Borrarla?" /></form>
                        </div>
                      </td>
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
