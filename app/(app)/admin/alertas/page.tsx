import type { Metadata } from 'next';
import { db, now } from '@/lib/server/db';
import { demand, demandLabel, matchNew, pendingHits, type Alert } from '@/lib/server/alerts';
import { waLink } from '@/lib/server/billing';
import { alertSent, alertStatus, watchSent } from '@/lib/server/actions/alertas';
import { checkWatches, pendingWatchEvents, WATCH_LABEL } from '@/lib/server/watches';
import { fmtC } from '@/lib/data';
import { PUBLIC_OFFSET } from '@/lib/server/listings';
import { Kpi } from '@/components/app/Charts';
import { zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

export const metadata: Metadata = { title: 'Alertas de búsqueda' };
const TABS = [['avisar', 'Para avisar'], ['demanda', 'Demanda sin cubrir'], ['todas', 'Todas las alertas']] as const;

export default async function Alertas({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'avisar';
  matchNew();
  const site = (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');
  const k = db().prepare(
    `SELECT COUNT(CASE WHEN status = 'activa' THEN 1 END) act, COUNT(CASE WHEN status = 'activa' AND hits = 0 THEN 1 END) unmet,
            COUNT(CASE WHEN status = 'baja' THEN 1 END) baja, COUNT(CASE WHEN created_at > ? THEN 1 END) week FROM alerts`,
  ).get(now() - 7 * 864e5) as { act: number; unmet: number; baja: number; week: number };
  const pend = pendingHits();
  checkWatches();
  const wev = pendingWatchEvents();
  const appLine = `\n\nBajate la app de inmoya y enterate primero: ${site}/?app=1&instalar=1`;
  const d = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return (
    <>
      <div className="ap-head">
        <div><h1>Alertas de búsqueda</h1><p>Gente que buscó y no encontró, o que quiere enterarse primero. Cuando entra algo que coincide, aparece en “Para avisar”.</p></div>
      </div>
      <div className="kpis">
        <Kpi k="Alertas activas" n={k.act}><span className="small muted">{k.week} nuevas esta semana</span></Kpi>
        <Kpi k="Todavía sin nada que mostrarles" n={k.unmet}><span className="small muted">Demanda sin cubrir</span></Kpi>
        <Kpi k="Coincidencias para avisar" n={pend.length}><span className="small muted">+ {wev.length} favoritos con novedades</span></Kpi>
        <Kpi k="Se dieron de baja" n={k.baja} />
      </div>
      <div className="row" aria-label="Secciones">
        {TABS.map(([t, l]) => <a key={t} href={`/admin/alertas?tab=${t}`} className="chip" aria-pressed={tab === t} style={{ textDecoration: 'none' }}>{l}</a>)}
      </div>

      {tab === 'avisar' && (
        <section className="card">
          <h2>Coincidencias nuevas</h2>
          <p className="small muted" style={{ margin: 0 }}>El botón abre WhatsApp con el mensaje armado. Cuando lo mandes, marcalo como avisado. Las notificaciones automáticas llegan con el módulo de push.</p>
          {!pend.length && <div className="empty"><strong>Nada para avisar</strong><span>Cuando se publique algo que coincida con una alerta, aparece acá.</span></div>}
          {pend.map((h) => {
            const link = `${site}/propiedad/${PUBLIC_OFFSET + h.listing_id}`;
            const name = h.title || `${h.tipo}${h.barrio ? ' en ' + h.barrio : ''}`;
            const txt = `¡Hola${h.name ? ' ' + h.name : ''}! Entró algo que coincide con tu búsqueda en inmoya (${h.summary}):\n\n${name}\n${link}${appLine}\n\nSi ya no te interesa, te das de baja acá: ${site}/alerta/baja/${h.token}`;
            return (
              <div className="chg" key={`${h.alert_id}-${h.listing_id}`}>
                <div><b>{h.name || 'Sin nombre'}</b> <span className="small muted">· {h.whatsapp || h.email}</span><div className="small">{h.summary}</div><div className="small muted">Coincide: <a href={link} target="_blank">{name}</a> · {zoneName(h.zona as ZoneId)} · {d(h.ts)}</div></div>
                <div />
                <div className="act row">
                  {h.whatsapp && <a className="btn sm btn-mint" href={waLink(h.whatsapp, txt)} target="_blank" rel="noopener">Avisar por WhatsApp</a>}
                  {h.email && <a className="btn sm btn-line" href={`mailto:${h.email}?subject=${encodeURIComponent('Entró algo para tu búsqueda en inmoya')}&body=${encodeURIComponent(txt)}`}>Avisar por email</a>}
                  <form action={alertSent}><input type="hidden" name="a" value={h.alert_id} /><input type="hidden" name="l" value={h.listing_id} /><button className="btn sm btn-line">Marcar avisado</button></form>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {tab === 'avisar' && (
        <section className="card">
          <h2>Favoritos con novedades</h2>
          <p className="small muted" style={{ margin: 0 }}>Gente que guardó una propiedad y pidió que le avisemos si baja, se reserva o vuelve a estar.</p>
          {!wev.length && <div className="empty"><strong>Sin novedades</strong><span>Cuando una propiedad en favoritos cambie de precio o de estado, aparece acá.</span></div>}
          {wev.map((e) => {
            const link = `${site}/propiedad/${e.listing_id}`;
            const name = e.title || `${e.tipo}${e.barrio ? ' en ' + e.barrio : ''}`;
            const cur = e.op === 'venta' ? 'USD' : 'ARS';
            const what = e.kind === 'baja' && e.old_price && e.new_price ? `bajó de ${fmtC(e.old_price, cur)} a ${fmtC(e.new_price, cur)}` : WATCH_LABEL[e.kind].toLowerCase();
            const txt = `¡Hola${e.name ? ' ' + e.name : ''}! Una propiedad que guardaste en inmoya ${what}:\n\n${name}\n${link}${appLine}`;
            return (
              <div className="chg" key={e.id}>
                <div><b>{e.name || 'Sin nombre'}</b> <span className="small muted">· {e.whatsapp || e.email}</span><div className="small"><span className="pill">{WATCH_LABEL[e.kind]}</span> {what}</div><div className="small muted"><a href={link} target="_blank">{name}</a> · {d(e.ts)}</div></div>
                <div />
                <div className="act row">
                  {e.whatsapp && <a className="btn sm btn-mint" href={waLink(e.whatsapp, txt)} target="_blank" rel="noopener">Avisar por WhatsApp</a>}
                  {e.email && <a className="btn sm btn-line" href={`mailto:${e.email}?subject=${encodeURIComponent('Novedades de una propiedad que guardaste')}&body=${encodeURIComponent(txt)}`}>Avisar por email</a>}
                  <form action={watchSent}><input type="hidden" name="id" value={e.id} /><button className="btn sm btn-line">Marcar avisado</button></form>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {tab === 'demanda' && (
        <section className="card">
          <h2>Lo que se busca y no hay</h2>
          <p className="small muted" style={{ margin: 0 }}>Últimos 90 días, agrupado y sin datos personales. Es lo que podés mostrarle a las inmobiliarias para que capten.</p>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Búsqueda</th><th>Personas</th><th>Sin nada todavía</th></tr></thead>
            <tbody>{demand().map((r, i) => <tr key={i}><td>{demandLabel(r)}</td><td>{r.people}</td><td>{r.unmet ? <span className="pill w">{r.unmet}</span> : <span className="pill">0</span>}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}

      {tab === 'todas' && (
        <section className="card">
          <h2>Todas las alertas</h2>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Persona</th><th>Busca</th><th>Coincidencias</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {(db().prepare('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 500').all() as unknown as Alert[]).map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name || 'Sin nombre'}</b><div className="small muted">{[a.whatsapp, a.email].filter(Boolean).join(' · ')}</div><div className="tiny muted">{d(a.created_at)} · {a.source === 'sin_resultados' ? 'buscó y no encontró' : 'desde el buscador'}</div></td>
                  <td>{a.summary}</td>
                  <td>{a.hits} · avisadas {a.notified}</td>
                  <td><span className={`pill ${a.status === 'activa' ? '' : 'n'}`}>{a.status === 'activa' ? 'Activa' : 'De baja'}</span></td>
                  <td><form action={alertStatus}><input type="hidden" name="id" value={a.id} /><button className="btn sm btn-line" name="to" value={a.status === 'activa' ? 'baja' : 'activa'}>{a.status === 'activa' ? 'Dar de baja' : 'Reactivar'}</button></form></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </section>
      )}
    </>
  );
}
