import Link from 'next/link';
import { db, getSetting, now } from '@/lib/server/db';
import { PUBLIC_OFFSET, parseJSON } from '@/lib/server/listings';
import { SITE_URL } from '@/lib/seo';
import { SOURCE_LABEL, activeFeatured, expiredFeatured, featTitle, isLive, type FeatRow, type FeatSource } from '@/lib/server/featured';
import { addFeatured, moveFeatured, removeFeatured, setFeaturedUntil } from '@/lib/server/actions/destacados';
import { Kpi } from '@/components/app/Charts';
import { Thumb } from '@/components/app/Thumb';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { fmtC, zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

const OK: Record<string, [string, boolean]> = {
  destacado: ['Listo, quedó destacada.', true],
  extendido: ['Listo, se sumaron los días.', true],
  'fecha-ok': ['Listo, cambió la fecha de vencimiento.', true],
  quitado: ['Se quitó el destacado.', true],
  orden: ['Orden de la portada actualizado.', true],
  'no-existe': ['No encontré esa propiedad. Revisá el número.', false],
  'no-publicada': ['Esa propiedad no está publicada: primero tiene que estar activa.', false],
  fecha: ['Elegí una fecha que todavía no pasó.', false],
};

const day = (t: number) => new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Mendoza' });
const isoDay = (t: number) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10);
const wa = (n: string | null, text: string) => (n ? `https://wa.me/${n.replace(/\D/g, '')}?text=${encodeURIComponent(text)}` : null);
const ACTION: Record<string, string> = { alta: 'Destacó', extension: 'Extendió', quita: 'Quitó', orden: 'Reordenó' };
const SRC_PILL: Record<FeatSource, string> = { plan: 'pill n', pago: 'pill m', admin: 'pill' };

function Prop({ r }: { r: FeatRow }) {
  return (
    <div className="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
      <Thumb photo={parseJSON<string[]>(r.photos, [])[0]} zona={r.zona} />
      <div style={{ minWidth: 0 }}>
        <a href={`/propiedad/${PUBLIC_OFFSET + r.id}`} target="_blank" rel="noopener" style={{ color: 'var(--text)', fontWeight: 700, textDecoration: 'none' }}>{featTitle(r)}</a>
        <div className="small muted">{r.op === 'venta' ? 'Venta' : 'Alquiler'} · {r.barrio || zoneName(r.zona as ZoneId)} · {r.price ? fmtC(r.price, r.op === 'venta' ? 'USD' : 'ARS') : 'sin precio'}</div>
        <div className="tiny muted">N° {PUBLIC_OFFSET + r.id}</div>
      </div>
    </div>
  );
}

const Hidden = ({ id, back }: { id: number; back: string }) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="back" value={back} /></>;

/** Gestión de destacados. Se usa en /admin/destacados y dentro de Todo lo publicado. */
export async function DestacadosView({ q: q0, okKey, base = '/admin/destacados', embedded }: { q?: string; okKey?: string; base?: string; embedded?: boolean }) {
  const q = (q0 ?? '').trim();
  const t = now();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const planName = (id: string) => plans.find((p) => p.id === id)?.name ?? id;
  const act = activeFeatured();
  const exp = expiredFeatured();
  const live = act.filter(isLive);
  const onHome = new Set(live.slice(0, 6).map((r) => r.id));
  const soon = act.filter((r) => r.featured_until - t < 7 * 864e5).length;
  const month = new Date(t).toISOString().slice(0, 7);
  const income = (db().prepare("SELECT COALESCE(SUM(amount), 0) n FROM charges WHERE kind IN ('destacado','aviso_dest') AND status = 'pagado' AND strftime('%Y-%m', paid_at / 1000, 'unixepoch') = ?").get(month) as { n: number }).n;
  const found = q
    ? (db().prepare(
        `SELECT l.id, l.title, l.tipo, l.op, l.zona, l.barrio, l.price, l.dorms, l.m2, l.photos, l.status, l.featured_until, b.name b_name
         FROM listings l JOIN businesses b ON b.id = l.business_id
         WHERE l.status IN ('activa','reservada') AND (l.title LIKE ? OR l.barrio LIKE ? OR b.name LIKE ? OR l.id = ? OR l.id = ?)
         ORDER BY l.published_at DESC LIMIT 20`,
      ).all(`%${q}%`, `%${q}%`, `%${q}%`, Number(q) || -1, (Number(q) || 0) - PUBLIC_OFFSET) as unknown as (FeatRow & { b_name: string })[])
    : [];
  const log = db().prepare(
    `SELECT f.*, l.title, l.tipo, l.dorms, b.name b_name FROM featured_log f LEFT JOIN listings l ON l.id = f.listing_id LEFT JOIN businesses b ON b.id = f.business_id
     ORDER BY f.ts DESC LIMIT 30`,
  ).all() as { id: number; listing_id: number; action: string; source: FeatSource; until: number | null; author: string | null; ts: number; title: string | null; tipo: string; dorms: number; b_name: string | null }[];
  const ok = okKey ? OK[okKey] : undefined;

  return (
    <>
      {!embedded && <div className="ap-head">
        <div>
          <h1>Destacados</h1>
          <p>Quién está destacado, hasta cuándo y en qué orden sale en la portada. Las inmobiliarias destacan con su plan (7 días) o pagando (30 días); desde acá podés sumar, extender o quitar.</p>
        </div>
      </div>}
      {ok && <div className={ok[1] ? 'okmsg' : 'err'} role="status">{ok[0]}</div>}

      <div className="kpis">
        <Kpi k="Destacados vigentes" n={act.length}><span className="small muted">{live.length} publicados ahora</span></Kpi>
        <Kpi k="En la portada" n={<>{onHome.size} <span className="small muted">/ 6</span></>}><span className="small muted">{live.length > 6 ? `${live.length - 6} esperan lugar` : 'Lugares libres los completa Portada y textos'}</span></Kpi>
        <Kpi k="Vencen en 7 días" n={soon}><span className="small muted">Buen momento para ofrecer renovar</span></Kpi>
        <Kpi k="Cobrado en destacados" n={'$ ' + Math.round(income).toLocaleString('es-AR')}><span className="small muted">Este mes</span></Kpi>
      </div>

      <section className="card">
        <h2>Vigentes, en el orden de la portada</h2>
        {!act.length ? (
          <div className="empty"><strong>No hay propiedades destacadas ahora</strong><span>Destacá una abajo, o esperá a que una inmobiliaria use su plan o pague.</span></div>
        ) : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Orden</th><th>Propiedad</th><th>Negocio</th><th>Cómo</th><th>Hasta</th><th>Acciones</th></tr></thead>
            <tbody>
              {act.map((r, i) => {
                const left = Math.ceil((r.featured_until - t) / 864e5);
                return (
                  <tr key={r.id}>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: 'nowrap', alignItems: 'center' }}>
                        <b style={{ minWidth: 18 }}>{i + 1}</b>
                        <form action={moveFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="dir" value="up" /><button className="btn sm btn-line" disabled={i === 0} aria-label="Subir">↑</button></form>
                        <form action={moveFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="dir" value="down" /><button className="btn sm btn-line" disabled={i === act.length - 1} aria-label="Bajar">↓</button></form>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        {onHome.has(r.id) ? <span className="pill m" style={{ fontSize: 11 }}>En portada</span>
                          : !isLive(r) ? <span className="pill n" style={{ fontSize: 11 }}>No publicada</span>
                          : <span className="pill n" style={{ fontSize: 11 }}>Solo marca</span>}
                      </div>
                    </td>
                    <td><Prop r={r} /></td>
                    <td><b>{r.b_name}</b><div className="small muted">Plan {planName(r.b_plan)}</div>{r.b_whatsapp && <div className="tiny muted">{r.b_whatsapp}</div>}</td>
                    <td><span className={SRC_PILL[r.source ?? 'plan']} style={{ fontSize: 11 }}>{SOURCE_LABEL[r.source ?? 'plan']}</span>{r.since && <div className="tiny muted" style={{ marginTop: 4 }}>Desde {day(r.since)}</div>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <b>{day(r.featured_until)}</b>
                      <div className="small" style={{ color: left <= 3 ? 'var(--sun-d)' : 'var(--muted)' }}>{left <= 1 ? 'Vence hoy o mañana' : `Quedan ${left} días`}</div>
                    </td>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: 'wrap', maxWidth: 330 }}>
                        <form action={addFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="days" value="7" /><button className="btn sm btn-line">+7 días</button></form>
                        <form action={addFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="days" value="30" /><button className="btn sm btn-line">+30 días</button></form>
                        <form action={removeFeatured}><Hidden id={r.id} back={base} /><button className="btn sm btn-line">Quitar</button></form>
                        <form action={setFeaturedUntil} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          <Hidden id={r.id} back={base} />
                          <input type="date" name="until" className="inp" defaultValue={isoDay(r.featured_until)} min={isoDay(t + 864e5)} aria-label="Nueva fecha de vencimiento" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} />
                          <button className="btn sm btn-line">Cambiar fecha</button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
        <p className="small muted" style={{ margin: 0 }}>Los primeros 6 publicados salen en la franja Destacados de la portada; todos llevan la marca Destacada en las búsquedas, sin cambiar el orden de los resultados.</p>
      </section>

      <section className="card">
        <h2>Destacar una propiedad</h2>
        <form className="row" action={base.split('?')[0]}>
          {embedded && <input type="hidden" name="ver" value="destacadas" />}
          <input className="inp" name="q" defaultValue={q} placeholder="Título, barrio, inmobiliaria o N° de propiedad" style={{ width: 340 }} />
          <button className="btn btn-line">Buscar</button>
        </form>
        {q && (!found.length ? <p className="small muted">No encontré propiedades publicadas con “{q}”.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Propiedad</th><th>Negocio</th><th>Destacar</th></tr></thead>
            <tbody>
              {found.map((r) => {
                const on = (r.featured_until ?? 0) > t;
                return (
                  <tr key={r.id}>
                    <td><Prop r={r} /></td>
                    <td>{r.b_name}</td>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: 'nowrap', alignItems: 'center' }}>
                        {on && <span className="pill m" style={{ fontSize: 11 }}>Hasta {day(r.featured_until)}</span>}
                        {[7, 30].map((d) => (
                          <form key={d} action={addFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="days" value={d} /><button className="btn sm btn-mint">{on ? `+${d} días` : `${d} días`}</button></form>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        ))}
      </section>

      <section className="card">
        <h2>Vencidos hace poco</h2>
        <p className="small muted" style={{ margin: 0 }}>Los que terminaron en los últimos 45 días. Escribiles para ofrecer renovar, o reactivalos vos.</p>
        {!exp.length ? <p className="small muted">Ninguno.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Propiedad</th><th>Negocio</th><th>Cómo</th><th>Venció</th><th></th></tr></thead>
            <tbody>
              {exp.map((r) => {
                const link = wa(r.b_whatsapp, `Hola ${r.b_name}, te escribo de inmoya. El destacado de "${featTitle(r)}" terminó el ${day(r.featured_until)}. ¿Querés renovarlo?\n${SITE_URL}/propiedad/${PUBLIC_OFFSET + r.id}`);
                return (
                  <tr key={r.id}>
                    <td><Prop r={r} /></td>
                    <td><b>{r.b_name}</b><div className="small muted">Plan {planName(r.b_plan)}</div></td>
                    <td><span className={SRC_PILL[r.source ?? 'plan']} style={{ fontSize: 11 }}>{SOURCE_LABEL[r.source ?? 'plan']}</span></td>
                    <td style={{ whiteSpace: 'nowrap' }}>{day(r.featured_until)}</td>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        {link && <a className="btn sm btn-line" href={link} target="_blank" rel="noopener">WhatsApp</a>}
                        {isLive(r) && <form action={addFeatured}><Hidden id={r.id} back={base} /><input type="hidden" name="days" value="30" /><button className="btn sm btn-line">Reactivar 30 días</button></form>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>Historial</h2>
        {!log.length ? <p className="small muted" style={{ margin: 0 }}>Todavía no hay movimientos. Desde ahora queda anotado cada destacado: quién, cómo y hasta cuándo.</p> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Cuándo</th><th>Qué pasó</th><th>Propiedad</th><th>Negocio</th><th>Hasta</th></tr></thead>
            <tbody>
              {log.map((e) => (
                <tr key={e.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{day(e.ts)}</td>
                  <td>{ACTION[e.action] ?? e.action} <span className="small muted">· {e.source === 'admin' ? (e.author ? `inmoya (${e.author})` : 'inmoya') : SOURCE_LABEL[e.source]}</span></td>
                  <td><Link href={`/propiedad/${PUBLIC_OFFSET + e.listing_id}`} target="_blank">{e.title || featTitle({ title: null, tipo: e.tipo ?? 'Propiedad', dorms: e.dorms ?? 0 })}</Link></td>
                  <td>{e.b_name ?? '—'}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{e.until ? day(e.until) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
