import Link from 'next/link';
import { db, now } from '@/lib/server/db';
import { PUBLIC_OFFSET, parseJSON, type ListingRow } from '@/lib/server/listings';
import { adminBulk, adminBump, adminImport, adminListing, viewAs } from '@/lib/server/actions/admin';
import { addFeatured, removeFeatured } from '@/lib/server/actions/destacados';
import { DestacadosView } from '@/components/admin/DestacadosView';
import { AnaliticaView } from '@/components/admin/AnaliticaView';
import { RefreshView } from '@/components/admin/RefreshView';
import { Thumb } from '@/components/app/Thumb';
import { ZONES, fmtC, zoneName } from '@/lib/data';
import { regionName } from '@/lib/geo';
import { wmGlobal } from '@/lib/server/watermark';
import { toggleWmGlobal } from '@/lib/server/actions/launch';
import { KINDS, STATUS_LABEL, kindLabel } from '@/lib/plans';
import { OP_TXT, opFrom } from '@/lib/temporario';
import { TIPOS, tipoDef, isTipo } from '@/lib/tipos';
import type { ZoneId } from '@/lib/types';

// Todo lo publicado en un solo lugar: propiedades de todos (inmobiliarias y dueños), negocios y servicios, y banners.
type SP = { ver?: string; q?: string; op?: string; estado?: string; tipo?: string; kind?: string; dest?: string; zona?: string; p?: string; ok?: string; n?: string; d?: string; biz?: string; item?: string; pub?: string; err?: string };
type L = ListingRow & { b_name: string; b_kind: string; b_id: number; views: number; leads: number };
type B = { id: number; name: string; slug: string; kind: string; plan: string; verified: number; status: string; zones: string; whatsapp: string | null; created_at: number; props: number; leads: number; views: number };
type Bn = { id: number; name: string; advertiser: string; status: string; slots: string; ends_at: number | null; views: number; clicks: number };

const PER = 60;
const DAY = 864e5;

export default async function Publicado({ searchParams }: { searchParams: Promise<SP> }) {
  const raw = await searchParams as Record<string, string | string[] | undefined>;
  // Varios valores (zona=a&zona=b) quedan como "a,b" para que los links y paginado los conserven.
  const sp = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.filter(Boolean).join(',') : v])) as SP;
  const ver = ['propiedades', 'negocios', 'banners', 'destacadas', 'refresh', 'estadisticas', 'importar'].includes(sp.ver ?? '') ? sp.ver! : 'ultimo';
  const q = (sp.q ?? '').trim();
  const t = now();
  const since = t - 30 * DAY;
  const qs = (patch: Partial<SP>) => {
    const u = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return '/admin/publicado' + (u.toString() ? '?' + u : '');
  };
  const back = qs({});

  // ——— Totales ———
  const tot = db().prepare(
    `SELECT SUM(status='activa') activas, SUM(status='pausada') pausadas, SUM(status='revision') revision, SUM(status='borrador') borradores,
       SUM(status IN ('vendida','vencida','rechazada')) cerradas, SUM(status='activa' AND op='temporario') temporarios, SUM(featured_until > ?) destacadas, COUNT(*) total FROM listings`,
  ).get(t) as Record<string, number>;
  const kinds = new Map((db().prepare("SELECT kind, COUNT(*) n FROM businesses WHERE status = 'activo' GROUP BY kind").all() as { kind: string; n: number }[]).map((r) => [r.kind, r.n]));
  const bnAct = (db().prepare("SELECT COUNT(*) n FROM banners WHERE status = 'activo' AND (ends_at IS NULL OR ends_at > ?)").get(t) as { n: number }).n;

  const bumpsMes = (db().prepare('SELECT COUNT(*) n FROM bumps WHERE ts >= ?').get(new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()) as { n: number }).n;
  const tabs: [string, string, number][] = [
    ['ultimo', 'Lo último cargado', 0],
    ['propiedades', 'Propiedades', tot.total ?? 0],
    ['negocios', 'Negocios y servicios', [...kinds.values()].reduce((a, b) => a + b, 0)],
    ['banners', 'Banners', bnAct],
    ['destacadas', '★ Destacadas', tot.destacadas ?? 0],
    ['refresh', '↑ Refresh y vencimientos', bumpsMes],
    ['estadisticas', 'Estadísticas', 0],
    ['importar', '⤓ Importar a un negocio', 0],
  ];

  return (
    <>
      <div className="ap-head">
        <div><h1>Todo lo publicado</h1><p>Propiedades de inmobiliarias y dueños, negocios, servicios y banners, en un solo lugar. Buscá, filtrá y actuá sin entrar a cada panel.</p></div>
      </div>
      <div className="pub-kpis">
        <Kpi n={tot.activas} l="Propiedades activas" href={qs({ ver: 'propiedades', estado: 'activa', p: '' })} />
        <Kpi n={tot.temporarios} l="Temporarios activos" href={qs({ ver: 'propiedades', estado: 'activa', op: 'temporario', p: '' })} />
        <Kpi n={tot.destacadas} l="Destacadas ahora" href={qs({ ver: 'propiedades', dest: '1', estado: '', p: '' })} />
        <Kpi n={tot.revision} l="Esperando revisión" href="/admin/moderacion" />
        <Kpi n={tot.pausadas} l="Pausadas" href={qs({ ver: 'propiedades', estado: 'pausada', p: '' })} />
        {KINDS.map((k) => <Kpi key={k.id} n={kinds.get(k.id) ?? 0} l={k.label} href={qs({ ver: 'negocios', kind: k.id, p: '' })} />)}
        <Kpi n={bnAct} l="Banners al aire" href={qs({ ver: 'banners', p: '' })} />
      </div>
      <nav className="pub-tabs" aria-label="Qué ver">
        {tabs.map(([id, l, n]) => <Link key={id} href={`/admin/publicado?ver=${id}`} aria-current={ver === id ? 'page' : undefined}>{l}{!['ultimo', 'estadisticas', 'importar'].includes(id) && <span>{n}</span>}</Link>)}
      </nav>
      {(() => { const g = wmGlobal(); return (
        <form action={toggleWmGlobal} className="pub-wm small">
          <input type="hidden" name="on" value={g.on ? '0' : '1'} />
          Sello de inmoya abajo a la derecha en todas las fotos: <b>{g.on ? 'prendido' : 'apagado'}</b>. Los negocios que prenden su marca llevan los dos logos.
          <button className="btn sm btn-line">{g.on ? 'Apagar' : 'Prender'}</button>
        </form>
      ); })()}
      {sp.ok === 'sello' && <div className="okmsg" role="status">Listo. Las fotos se actualizan solas.</div>}
      {sp.ok === 'lote' && <div className="okmsg" role="status">Listo, cambiamos {sp.n ?? 0}.</div>}
      {sp.ok === 'importadas' && <div className="okmsg" role="status">Listo: {sp.n ?? 0} cargadas{Number(sp.pub) ? `, ${sp.pub} ya publicadas` : ' como borrador'}. Las ves abajo, filtradas por ese negocio.</div>}
      {sp.err && <div className="err" role="alert">{sp.err}</div>}
      {ver === 'importar' && <Importar biz={sp.biz} />}
      {sp.ok === 'subida' && ver === 'propiedades' && <div className="okmsg" role="status">Listo, la subimos al principio.</div>}
      {ver === 'ultimo' && <Ultimo />}
      {ver === 'propiedades' && <Props sp={sp} q={q} since={since} back={back} qs={qs} />}
      {ver === 'negocios' && <Negocios sp={sp} q={q} since={since} />}
      {ver === 'banners' && <Banners q={q} />}
      {ver === 'destacadas' && <DestacadosView embedded base="/admin/publicado?ver=destacadas" q={sp.q} okKey={sp.ok} />}
      {ver === 'refresh' && <RefreshView biz={sp.biz} item={sp.item} ok={sp.ok} />}
      {ver === 'estadisticas' && (
        <>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', margin: '0 0 12px' }}>
            <Link className="btn sm btn-line" href="/admin/google">Google: búsquedas y Analytics</Link>
            <Link className="btn sm btn-line" href="/admin/analitica">Abrir analítica completa</Link>
          </div>
          <AnaliticaView embedded d={sp.d} base="/admin/publicado?ver=estadisticas&" />
        </>
      )}
    </>
  );
}

function Kpi({ n, l, href }: { n: number | null; l: string; href: string }) {
  return <Link href={href} className="pub-kpi"><b>{(n ?? 0).toLocaleString('es-AR')}</b><span>{l}</span></Link>;
}

function Props({ sp, q, since, back, qs }: { sp: SP; q: string; since: number; back: string; qs: (p: Partial<SP>) => string }) {
  const t = now();
  const where: string[] = ['1=1'];
  const args: (string | number)[] = [];
  if (q) {
    const code = Number(q.replace(/^iny-?/i, '').replace(/\D/g, ''));
    where.push(`(l.title LIKE ? OR l.calle LIKE ? OR l.barrio LIKE ? OR b.name LIKE ? OR l.id = ? OR l.id = ?)`);
    // INY-11001 → 11001 - 1000 = 10001 (número público) → 1 (interno). También acepta el número interno directo.
    const pub = code - 1000 >= PUBLIC_OFFSET ? code - 1000 - PUBLIC_OFFSET : -1;
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`, pub, code > 0 && code < 1000 ? code : -1);
  }
  if (sp.op && ['venta', 'alquiler', 'temporario'].includes(sp.op)) { where.push('l.op = ?'); args.push(sp.op); }
  if (sp.estado && STATUS_LABEL[sp.estado]) { where.push('l.status = ?'); args.push(sp.estado); }
  if (sp.tipo && isTipo(sp.tipo)) { where.push('l.tipo = ?'); args.push(sp.tipo); }
  if (sp.kind && KINDS.some((k) => k.id === sp.kind)) { where.push('b.kind = ?'); args.push(sp.kind); }
  if (sp.dest === '1') { where.push('l.featured_until > ?'); args.push(t); }
  const zonas = zonasOf(sp.zona);
  const bizIds = idsOf(sp.biz);
  if (zonas.length) { where.push(`l.zona IN (${zonas.map(() => '?').join(',')})`); args.push(...zonas); }
  if (bizIds.length) { where.push(`l.business_id IN (${bizIds.map(() => '?').join(',')})`); args.push(...bizIds); }
  const bizs = bizList();
  const page = Math.max(1, Number(sp.p) || 1);
  const total = (db().prepare(`SELECT COUNT(*) n FROM listings l JOIN businesses b ON b.id = l.business_id WHERE ${where.join(' AND ')}`).get(...args) as { n: number }).n;
  const rows = db().prepare(
    `SELECT l.*, b.name b_name, b.kind b_kind, b.id b_id,
       (SELECT COUNT(*) FROM events e WHERE e.prop_id = ${PUBLIC_OFFSET} + l.id AND e.type = 'ficha_view' AND e.ts >= ?) views,
       (SELECT COUNT(*) FROM leads WHERE listing_id = l.id) leads
     FROM listings l JOIN businesses b ON b.id = l.business_id WHERE ${where.join(' AND ')}
     ORDER BY l.updated_at DESC LIMIT ${PER} OFFSET ${(page - 1) * PER}`,
  ).all(since, ...args) as unknown as L[];
  const pages = Math.ceil(total / PER);
  return (
    <section className="card">
      <form className="pub-filters">
        <input type="hidden" name="ver" value="propiedades" />
        <input className="inp" name="q" defaultValue={q} placeholder="Buscar: título, calle, barrio, negocio o código INY" aria-label="Buscar" />
        <select className="inp" name="op" defaultValue={sp.op ?? ''} aria-label="Operación"><option value="">Venta, alquiler y temporario</option>{(['venta', 'alquiler', 'temporario'] as const).map((o) => <option key={o} value={o}>{OP_TXT[o].short}</option>)}</select>
        <select className="inp" name="estado" defaultValue={sp.estado ?? ''} aria-label="Estado"><option value="">Todos los estados</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <ZonaPick sel={zonas} />
        <select className="inp" name="tipo" defaultValue={sp.tipo ?? ''} aria-label="Tipo"><option value="">Todos los tipos</option>{TIPOS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <select className="inp" name="kind" defaultValue={sp.kind ?? ''} aria-label="Quién publica"><option value="">Inmobiliarias y dueños</option><option value="inmobiliaria">Inmobiliarias</option><option value="particular">Dueños directos</option></select>
        <BizPick sel={bizIds} zonas={zonas} />
        <label className="row" style={{ gap: 6, alignItems: 'center' }}><input type="checkbox" name="dest" value="1" defaultChecked={sp.dest === '1'} /> Solo destacadas</label>
        <button className="btn btn-primary sm">Filtrar</button>
        {(q || sp.op || sp.estado || sp.tipo || sp.kind || sp.dest || sp.zona || sp.biz) && <Link href="/admin/publicado" className="btn btn-line sm">Limpiar</Link>}
      </form>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>{total.toLocaleString('es-AR')} propiedades{pages > 1 ? ` · página ${page} de ${pages}` : ''}. Visitas de los últimos 30 días.</p>
      {!rows.length ? <p className="small muted">No hay propiedades con esos filtros.</p> : (<>
        <form id="lote-props" action={adminBulk} className="row" style={{ gap: 8, margin: '6px 0 10px', flexWrap: 'wrap' }}>
          <input type="hidden" name="que" value="props" /><input type="hidden" name="back" value={back} />
          <span className="small">Con los tildados:</span><button className="btn sm btn-line" name="to" value="pausada">Pausar</button><button className="btn sm btn-line" name="to" value="activa">Activar</button><button className="btn sm btn-line" name="to" value="rechazada">Bajar</button><button className="btn sm btn-line" name="to" value="destacar">★ Destacar 30 días</button>
          <span className="row" style={{ gap: 6 }}><select className="inp" name="biz_to" aria-label="Pasar a otro negocio" style={{ minHeight: 34, fontSize: 14, maxWidth: 220 }}><option value="">Pasar a otro negocio…</option>{bizs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="btn sm btn-line" name="to" value="mover">Pasar</button></span>
        </form>
        <div className="tbl-wrap"><table className="tbl pub-tbl">
          <thead><tr><th><span className="sr-only">Elegir</span></th><th></th><th>Propiedad</th><th>Publica</th><th>Precio</th><th>Estado</th><th>Visitas</th><th>Consultas</th><th>Acciones</th></tr></thead>
          <tbody>
            {rows.map((l) => {
              const ph = parseJSON<string[]>(l.photos, []);
              const op = opFrom(l.op);
              const pid = PUBLIC_OFFSET + l.id;
              const dest = (l.featured_until ?? 0) > now();
              const live = ['activa', 'reservada'].includes(l.status);
              return (
                <tr key={l.id}>
                  <td><input type="checkbox" form="lote-props" name="ids" value={l.id} aria-label="Elegir" /></td>
                  <td style={{ width: 64 }}><Thumb photo={ph[0]} zona={l.zona} /></td>
                  <td>
                    <b>{l.title || (isTipo(l.tipo) ? tipoDef(l.tipo).name : l.tipo)}</b>
                    <div className="tiny muted">{OP_TXT[op].short} · {isTipo(l.tipo) ? tipoDef(l.tipo).short : l.tipo} · {l.barrio || zoneName(l.zona as ZoneId)} · INY-{1000 + pid}</div>
                    {dest && <span className="pub-tag">★ Destacada</span>}
                  </td>
                  <td><b className="small">{l.b_name}</b><div className="tiny muted">{kindLabel(l.b_kind)}</div></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{l.price ? fmtC(l.price, op === 'venta' ? 'USD' : 'ARS') + OP_TXT[op].per : '—'}</td>
                  <td><span className={'pub-st st-' + l.status}>{STATUS_LABEL[l.status] ?? l.status}</span></td>
                  <td>{l.views}</td>
                  <td>{l.leads}</td>
                  <td>
                    <div className="pub-acts">
                      {live && <a className="btn sm btn-line" href={`/propiedad/${pid}`} target="_blank" rel="noopener noreferrer">Ver</a>}
                      <form action={viewAs}><input type="hidden" name="id" value={l.b_id} /><input type="hidden" name="next" value={`/panel/propiedades/${l.id}`} /><button className="btn sm btn-line" title="Entra a su panel para editarla">Editar</button></form>
                      {l.status === 'activa' && <Act id={l.id} to="pausada" back={back} label="Pausar" />}
                      {['pausada', 'rechazada'].includes(l.status) && <Act id={l.id} to="activa" back={back} label="Activar" />}
                      {live && !dest && <form action={addFeatured}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="days" value="30" /><button className="btn sm btn-line" title="Destacar 30 días">★ Destacar</button></form>}
                      {live && <form action={adminBump}><input type="hidden" name="id" value={l.id} /><input type="hidden" name="back" value={back} /><button className="btn sm btn-line" title="Subir al principio sin gastar refresh del negocio">↑ Subir</button></form>}
                      <Link className="btn sm btn-line" href={`/admin/publicado?ver=refresh&item=${l.id}`} title="Historial de refresh">Refresh</Link>
                      {dest && <form action={removeFeatured}><input type="hidden" name="id" value={l.id} /><button className="btn sm btn-line">Quitar ★</button></form>}
                      {l.status !== 'rechazada' && <Act id={l.id} to="rechazada" back={back} label="Bajar" danger />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      </>)}
      {pages > 1 && (
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          {page > 1 && <Link className="btn btn-line sm" href={qs({ p: String(page - 1) })}>← Anteriores</Link>}
          {page < pages && <Link className="btn btn-line sm" href={qs({ p: String(page + 1) })}>Siguientes →</Link>}
        </div>
      )}
    </section>
  );
}

const zonasOf = (v?: string) => (v ?? '').split(',').filter((z) => ZONES.some((x) => x.id === z));
const idsOf = (v?: string) => (v ?? '').split(',').map(Number).filter((n) => n > 0);

/** Zonas con tildes, agrupadas por región. Sin JS: <details> + checkboxes. */
function ZonaPick({ sel }: { sel: string[] }) {
  const regs = [...new Set(ZONES.map((z) => z.region))];
  return (
    <details className="pub-multi">
      <summary className="inp">{sel.length ? (sel.length === 1 ? zoneName(sel[0] as ZoneId) : `${sel.length} zonas`) : 'Todas las zonas'}</summary>
      <div className="pub-multi-box">
        {regs.map((r) => (
          <fieldset key={r}><legend>{regionName(r)}</legend>
            {ZONES.filter((z) => z.region === r).map((z) => <label key={z.id}><input type="checkbox" name="zona" value={z.id} defaultChecked={sel.includes(z.id)} /> {z.name}</label>)}
          </fieldset>
        ))}
        <p className="tiny muted">Tildá una, varias o ninguna (= todas) y tocá Filtrar.</p>
      </div>
    </details>
  );
}

/** Negocios con tildes, agrupados por tipo y con sus zonas. Si hay zonas elegidas, muestra los que trabajan o publican ahí. */
function BizPick({ sel, zonas, name = 'biz' }: { sel: number[]; zonas: string[]; name?: string }) {
  const all = db().prepare(
    `SELECT b.id, b.name, b.kind, b.zones, (SELECT GROUP_CONCAT(DISTINCT zona) FROM listings WHERE business_id = b.id) lz
     FROM businesses b ORDER BY b.name COLLATE NOCASE`,
  ).all() as { id: number; name: string; kind: string; zones: string | null; lz: string | null }[];
  const zs = (b: typeof all[number]) => [...new Set([...parseJSON<string[]>(b.zones ?? '', []), ...(b.lz ?? '').split(',').filter(Boolean)])];
  const list = zonas.length ? all.filter((b) => sel.includes(b.id) || zs(b).some((z) => zonas.includes(z))) : all;
  const names = sel.map((id) => all.find((b) => b.id === id)?.name).filter(Boolean);
  return (
    <details className="pub-multi">
      <summary className="inp">{names.length ? (names.length === 1 ? names[0] : `${names.length} negocios`) : 'Todos los negocios'}</summary>
      <div className="pub-multi-box">
        {zonas.length > 0 && <p className="tiny muted">Mostrando los que trabajan o publican en las zonas elegidas ({list.length}).</p>}
        {KINDS.map((k) => {
          const g = list.filter((b) => b.kind === k.id);
          return g.length ? (
            <fieldset key={k.id}><legend>{k.label}</legend>
              {g.map((b) => {
                const z = zs(b).map((x) => { try { return zoneName(x as ZoneId); } catch { return x; } }).join(', ');
                return <label key={b.id}><input type="checkbox" name={name} value={b.id} defaultChecked={sel.includes(b.id)} /> {b.name}{z && <span className="tiny muted"> · {z}</span>}</label>;
              })}
            </fieldset>
          ) : null;
        })}
        {!list.length && <p className="small muted">No hay negocios en esas zonas.</p>}
      </div>
    </details>
  );
}

function bizList() {
  return db().prepare("SELECT id, name FROM businesses ORDER BY name COLLATE NOCASE").all() as { id: number; name: string }[];
}

function Importar({ biz }: { biz?: string }) {
  const bizs = bizList();
  const Sel = () => (
    <label className="fld"><span>¿A qué negocio van?</span>
      <select className="inp" name="biz" defaultValue={biz ?? ''} required><option value="">Elegí el negocio</option>{bizs.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
  );
  const Pub = () => <label className="row small" style={{ gap: 6 }}><input type="checkbox" name="publish" /> Publicarlas directo (si tienen precio y fotos). Si no, quedan en borrador para revisar.</label>;
  return (
    <div className="two">
      <form action={adminImport} className="card" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
        <h2>Por link</h2>
        <p className="small muted" style={{ margin: 0 }}>Links de avisos de portales o de la web del negocio, uno por línea (hasta 30). Trae fotos, precio y datos.</p>
        <input type="hidden" name="how" value="link" /><Sel />
        <textarea className="inp" name="urls" rows={5} placeholder={'https://...\nhttps://...'} required />
        <Pub /><button className="btn btn-primary">Importar</button>
      </form>
      <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
        <form action={adminImport} className="card" style={{ display: 'grid', gap: 10 }}>
          <h2>Pegando el texto</h2>
          <input type="hidden" name="how" value="texto" /><Sel />
          <textarea className="inp" name="text" rows={4} placeholder="Texto del aviso (de Marketplace, WhatsApp, etc.)" required />
          <Pub /><button className="btn btn-primary">Importar</button>
        </form>
        <form action={adminImport} className="card" style={{ display: 'grid', gap: 10 }}>
          <h2>Planilla (CSV)</h2>
          <p className="small muted" style={{ margin: 0 }}>Hasta 500 filas. Columnas como titulo, operacion, tipo, precio, zona, m2, dormitorios, fotos (links).</p>
          <input type="hidden" name="how" value="planilla" /><Sel />
          <input type="file" name="file" accept=".csv,text/csv,text/plain" />
          <Pub /><button className="btn btn-primary">Importar</button>
        </form>
      </div>
    </div>
  );
}

function Act({ id, to, back, label, danger }: { id: number; to: string; back: string; label: string; danger?: boolean }) {
  return (
    <form action={adminListing}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={to} /><input type="hidden" name="back" value={back} />
      <button className={'btn sm ' + (danger ? 'btn-line danger' : 'btn-line')} title={danger ? 'La saca del sitio. Se puede volver a activar.' : undefined}>{label}</button>
    </form>
  );
}

function Negocios({ sp, q, since }: { sp: SP; q: string; since: number }) {
  const kind = KINDS.some((k) => k.id === sp.kind) ? sp.kind! : '';
  const zonas = zonasOf(sp.zona);
  const zw = zonas.length ? `AND (${zonas.map(() => `(b.zones LIKE ? OR EXISTS (SELECT 1 FROM listings x WHERE x.business_id = b.id AND x.zona = ?))`).join(' OR ')})` : '';
  const zargs = zonas.flatMap((z) => [`%"${z}"%`, z]);
  const rows = db().prepare(
    `SELECT b.id, b.name, b.slug, b.kind, b.plan, b.verified, b.status, b.zones, b.whatsapp, b.created_at,
       (SELECT COUNT(*) FROM listings WHERE business_id = b.id AND status = 'activa') props,
       (SELECT COUNT(*) FROM leads WHERE business_id = b.id AND ts >= ?) leads,
       (SELECT COUNT(*) FROM events WHERE business_id = b.id AND ts >= ?) views
     FROM businesses b WHERE (? = '' OR b.kind = ?) AND (? = '' OR b.name LIKE ? OR b.whatsapp LIKE ?) ${zw} ORDER BY b.created_at DESC LIMIT 300`,
  ).all(since, since, kind, kind, q, `%${q}%`, `%${q}%`, ...zargs) as unknown as B[];
  return (
    <section className="card">
      <form className="pub-filters">
        <input type="hidden" name="ver" value="negocios" />
        <input className="inp" name="q" defaultValue={q} placeholder="Buscar por nombre o WhatsApp" aria-label="Buscar" />
        <select className="inp" name="kind" defaultValue={kind} aria-label="Tipo de negocio"><option value="">Todos: inmobiliarias, dueños, comercios y servicios</option>{KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}</select>
        <ZonaPick sel={zonas} />
        <button className="btn btn-primary sm">Filtrar</button>
      </form>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>{rows.length} negocios. Consultas y visitas de los últimos 30 días. Plan y verificación se cambian en <Link href="/admin/negocios">Negocios</Link>.</p>
      <form id="lote-negocios" action={adminBulk} className="row" style={{ gap: 8, margin: '6px 0 10px', flexWrap: 'wrap' }}>
          <input type="hidden" name="que" value="negocios" /><input type="hidden" name="back" value={'/admin/publicado?ver=negocios'} />
          <span className="small">Con los tildados:</span><button className="btn sm btn-line" name="to" value="suspendido">Pausar negocio</button><button className="btn sm btn-line" name="to" value="activo">Reactivar</button>
        </form>
        <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th><span className="sr-only">Elegir</span></th><th>Negocio</th><th>Tipo</th><th>Zonas</th><th>Propiedades activas</th><th>Visitas</th><th>Consultas</th><th>Estado</th><th></th></tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td><input type="checkbox" form="lote-negocios" name="ids" value={b.id} aria-label="Elegir" /></td>
              <td><b>{b.name}</b>{b.verified ? <span className="pub-tag" style={{ marginLeft: 6 }}>✓ Verificado</span> : null}<div className="tiny muted">Plan {b.plan}{b.whatsapp ? ` · ${b.whatsapp}` : ''}</div></td>
              <td>{kindLabel(b.kind)}</td>
              <td className="small">{parseJSON<string[]>(b.zones, []).map((z) => { try { return zoneName(z as ZoneId); } catch { return z; } }).join(', ') || '—'}</td>
              <td>{['inmobiliaria', 'particular'].includes(b.kind) ? <Link href={`/admin/publicado?ver=propiedades&q=${encodeURIComponent(b.name)}`}>{b.props}</Link> : '—'}</td>
              <td>{b.views}</td>
              <td>{b.leads}</td>
              <td><span className={'pub-st ' + (b.status === 'activo' ? 'st-activa' : 'st-pausada')}>{b.status === 'activo' ? 'Activo' : 'Pausado'}</span></td>
              <td>
                <div className="pub-acts">
                  {['inmobiliaria', 'particular'].includes(b.kind) && <a className="btn sm btn-line" href={`/inmobiliaria/${b.slug}`} target="_blank" rel="noopener noreferrer">Ver</a>}
                  <Link className="btn sm btn-line" href={`/admin/publicado?ver=propiedades&biz=${b.id}${zonas.length ? '&zona=' + zonas.join(',') : ''}`}>Sus publicaciones{zonas.length ? ' en estas zonas' : ''}</Link>
                  <Link className="btn sm btn-line" href={`/admin/publicado?ver=importar&biz=${b.id}`}>Importarle</Link>
                  <form action={viewAs}><input type="hidden" name="id" value={b.id} /><button className="btn sm btn-line">Entrar a su panel</button></form>
                  <Link className="btn sm btn-line" href={`/admin/crm?q=${encodeURIComponent(b.name)}`}>CRM</Link>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

function Banners({ q }: { q: string }) {
  const rows = db().prepare(
    `SELECT b.id, b.name, b.advertiser, b.status, b.slots, b.ends_at, COALESCE(SUM(s.views), 0) views, COALESCE(SUM(s.clicks), 0) clicks
     FROM banners b LEFT JOIN banner_stats s ON s.banner_id = b.id WHERE (? = '' OR b.name LIKE ? OR b.advertiser LIKE ?) GROUP BY b.id ORDER BY b.id DESC LIMIT 200`,
  ).all(q, `%${q}%`, `%${q}%`) as unknown as Bn[];
  const t = now();
  return (
    <section className="card">
      <form className="pub-filters">
        <input type="hidden" name="ver" value="banners" />
        <input className="inp" name="q" defaultValue={q} placeholder="Buscar por banner o anunciante" aria-label="Buscar" />
        <button className="btn btn-primary sm">Filtrar</button>
      </form>
      <p className="small muted" style={{ margin: '4px 0 10px' }}>{rows.length} banners. Para crear, editar o pausar, entrá a <Link href="/admin/banners">Banners y publicidad</Link>.</p>
      <form id="lote-banners" action={adminBulk} className="row" style={{ gap: 8, margin: '6px 0 10px', flexWrap: 'wrap' }}>
          <input type="hidden" name="que" value="banners" /><input type="hidden" name="back" value={'/admin/publicado?ver=banners'} />
          <span className="small">Con los tildados:</span><button className="btn sm btn-line" name="to" value="pausado">Pausar</button><button className="btn sm btn-line" name="to" value="activo">Activar</button>
        </form>
        <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th><span className="sr-only">Elegir</span></th><th>Banner</th><th>Anunciante</th><th>Espacios</th><th>Hasta</th><th>Vistas</th><th>Clics</th><th>Estado</th></tr></thead>
        <tbody>
          {rows.map((b) => {
            const vencido = b.ends_at != null && b.ends_at < t;
            return (
              <tr key={b.id}>
                <td><input type="checkbox" form="lote-banners" name="ids" value={b.id} aria-label="Elegir" /></td>
                <td><b>{b.name}</b></td>
                <td>{b.advertiser}</td>
                <td className="small">{parseJSON<string[]>(b.slots, []).length}</td>
                <td className="small">{b.ends_at ? new Date(b.ends_at).toLocaleDateString('es-AR') : 'Sin fin'}</td>
                <td>{b.views.toLocaleString('es-AR')}</td>
                <td>{b.clicks.toLocaleString('es-AR')}{b.views ? <span className="tiny muted"> ({((b.clicks / b.views) * 100).toFixed(1)} %)</span> : null}</td>
                <td><span className={'pub-st ' + (b.status === 'activo' && !vencido ? 'st-activa' : 'st-pausada')}>{vencido ? 'Vencido' : b.status}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
    </section>
  );
}

const ago = (ts: number) => {
  const m = Math.round((now() - ts) / 60000);
  if (m < 60) return `hace ${Math.max(1, m)} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};

/** Lo último que se cargó en cada categoría, lo más nuevo primero. */
function Ultimo() {
  const N = 6;
  const props = (where: string) => db().prepare(
    `SELECT l.*, b.name b_name, b.kind b_kind, b.id b_id FROM listings l JOIN businesses b ON b.id = l.business_id WHERE ${where} ORDER BY l.created_at DESC LIMIT ${N}`,
  ).all() as unknown as L[];
  const biz = (kind: string) => db().prepare(`SELECT id, name, slug, kind, whatsapp, created_at, verified FROM businesses WHERE kind = ? ORDER BY created_at DESC LIMIT ${N}`).all(kind) as unknown as B[];
  const cats: { t: string; href: string; items: { key: string; title: string; sub: string; ts: number; photo?: string; zona?: string; link?: string }[] }[] = [
    ...([['venta', 'Ventas'], ['alquiler', 'Alquileres'], ['temporario', 'Temporarios']] as const).map(([op, t]) => ({
      t, href: `/admin/publicado?ver=propiedades&op=${op}`,
      items: props(`l.op = '${op}'`).map((l) => ({
        key: 'l' + l.id, title: l.title || (isTipo(l.tipo) ? tipoDef(l.tipo).name : l.tipo), ts: l.created_at, photo: parseJSON<string[]>(l.photos, [])[0], zona: l.zona,
        sub: `${l.b_name} · ${l.price ? fmtC(l.price, op === 'venta' ? 'USD' : 'ARS') + OP_TXT[op].per : 'sin precio'} · ${STATUS_LABEL[l.status] ?? l.status}`,
        link: ['activa', 'reservada'].includes(l.status) ? `/propiedad/${PUBLIC_OFFSET + l.id}` : undefined,
      })),
    })),
    ...KINDS.map((k) => ({
      t: k.id === 'inmobiliaria' ? 'Inmobiliarias' : k.id === 'particular' ? 'Dueños directos' : k.id === 'comercio' ? 'Comercios' : 'Servicios',
      href: `/admin/publicado?ver=negocios&kind=${k.id}`,
      items: biz(k.id).map((b) => ({ key: 'b' + b.id, title: b.name, ts: b.created_at, sub: `${b.verified ? 'Verificado' : 'Sin verificar'}${b.whatsapp ? ' · ' + b.whatsapp : ''}`, link: ['inmobiliaria', 'particular'].includes(b.kind) ? `/inmobiliaria/${b.slug}` : undefined })),
    })),
    {
      t: 'Banners', href: '/admin/publicado?ver=banners',
      items: (db().prepare(`SELECT id, name, advertiser, status, created_at FROM banners ORDER BY id DESC LIMIT ${N}`).all() as { id: number; name: string; advertiser: string; status: string; created_at: number | null }[])
        .map((b) => ({ key: 'n' + b.id, title: b.name, ts: b.created_at ?? 0, sub: `${b.advertiser} · ${b.status}` })),
    },
  ];
  return (
    <div className="pub-ult">
      {cats.map((c) => (
        <section className="card" key={c.t}>
          <div className="row sb" style={{ alignItems: 'baseline' }}><h2 style={{ margin: 0 }}>{c.t}</h2><Link className="small" href={c.href}>Ver todo →</Link></div>
          {!c.items.length ? <p className="small muted" style={{ margin: 0 }}>Todavía no hay nada cargado.</p> : (
            <ul className="pub-list">
              {c.items.map((it) => (
                <li key={it.key}>
                  {it.zona != null && <Thumb photo={it.photo} zona={it.zona} />}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <b>{it.link ? <a href={it.link} target="_blank" rel="noopener noreferrer">{it.title}</a> : it.title}</b>
                    <div className="tiny muted">{it.sub}</div>
                  </div>
                  {it.ts > 0 && <span className="tiny muted" style={{ whiteSpace: 'nowrap' }}>{ago(it.ts)}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
