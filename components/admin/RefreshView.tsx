import Link from 'next/link';
import { db, now } from '@/lib/server/db';
import { bumpBalance } from '@/lib/server/bumps';
import { PUBLIC_OFFSET } from '@/lib/server/listings';
import { adminBump, extendPaid, giftBumps } from '@/lib/server/actions/admin';
import { isTipo, tipoDef } from '@/lib/tipos';

// Refresh ("subir al principio") y renovaciones de avisos pagos, vistos desde el super admin:
// en general, por negocio (?biz=) y por aviso (?item=).

const DAY = 864e5;
const BASE = '/admin/publicado?ver=refresh';
const SRC: Record<string, string> = { plan: 'Del plan', extra: 'Comprado', admin: 'Regalo inmoya' };

type Log = { id: number; ts: number; source: string; listing_id: number; business_id: number; title: string | null; tipo: string; status: string | null; b_name: string };

const fecha = (ms: number) => new Date(ms).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Mendoza' });
const dia = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Argentina/Mendoza' });
const nombre = (r: { title: string | null; tipo: string }) => r.title || (isTipo(r.tipo) ? tipoDef(r.tipo).name : r.tipo);
const code = (id: number) => `INY-${1000 + PUBLIC_OFFSET + id}`;
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };

const LOG_SQL = `SELECT k.id, k.ts, k.source, k.listing_id, k.business_id, l.title, COALESCE(l.tipo, '') tipo, l.status, b.name b_name
  FROM bumps k JOIN businesses b ON b.id = k.business_id LEFT JOIN listings l ON l.id = k.listing_id`;

function Hidden({ back }: { back: string }) {
  return <input type="hidden" name="back" value={back} />;
}

function SubirAhora({ id, back }: { id: number; back: string }) {
  return <form action={adminBump}><input type="hidden" name="id" value={id} /><Hidden back={back} /><button className="btn sm btn-line" title="La sube al principio sin gastar los refresh del negocio">↑ Subir ahora</button></form>;
}

function Regalar({ biz, back }: { biz: number; back: string }) {
  return (
    <form action={giftBumps} className="row" style={{ gap: 4 }}>
      <input type="hidden" name="biz" value={biz} /><Hidden back={back} />
      <select name="n" defaultValue="5" aria-label="Cuántos regalar" style={{ width: 'auto' }}>{[1, 5, 10, 20].map((n) => <option key={n} value={n}>{n}</option>)}</select>
      <button className="btn sm btn-line">Regalar</button>
    </form>
  );
}

function LogTable({ rows, showBiz = true, showItem = true }: { rows: Log[]; showBiz?: boolean; showItem?: boolean; back?: string }) {
  if (!rows.length) return <p className="muted small">Todavía no hay refresh.</p>;
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr><th>Cuándo</th>{showItem && <th>Aviso</th>}{showBiz && <th>Negocio</th>}<th>De dónde salió</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{fecha(r.ts)}</td>
              {showItem && <td><Link href={`${BASE}&item=${r.listing_id}`}><b>{nombre(r)}</b></Link> <span className="muted small">{code(r.listing_id)}</span>{r.status == null && <span className="muted small"> (borrada)</span>}</td>}
              {showBiz && <td><Link href={`${BASE}&biz=${r.business_id}`}>{r.b_name}</Link></td>}
              <td><span className={'pub-tag' + (r.source === 'admin' ? ' on' : '')}>{SRC[r.source] ?? r.source}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RefreshView({ biz, item, ok }: { biz?: string; item?: string; ok?: string }) {
  const t = now();
  const ms = monthStart();
  const okTxt: Record<string, string> = { subida: 'Listo, la subimos al principio.', regalados: 'Listo, refresh regalados.', renovado: 'Listo, sumamos 30 días.', 'no-activa': 'Esa propiedad no está activa.' };
  const msg = ok && okTxt[ok] ? <div className={ok === "no-activa" ? "err" : "okmsg"} role="status">{okTxt[ok]}</div> : null;

  // ——— Un aviso ———
  if (item && Number(item)) {
    const id = Number(item);
    const back = `${BASE}&item=${id}`;
    const l = db().prepare('SELECT l.id, l.title, l.tipo, l.status, l.bumped_at, l.created_at, l.published_at, l.paid_until, l.business_id, b.name b_name FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.id = ?').get(id) as
      { id: number; title: string | null; tipo: string; status: string; bumped_at: number | null; created_at: number; published_at: number | null; paid_until: number | null; business_id: number; b_name: string } | undefined;
    const rows = db().prepare(`${LOG_SQL} WHERE k.listing_id = ? ORDER BY k.ts DESC LIMIT 200`).all(id) as Log[];
    return (
      <section>
        {msg}
        <p className="small"><Link href={BASE}>← Todos los refresh</Link></p>
        {l ? (
          <div className="card" style={{ padding: 16, marginBottom: 16 }}>
            <h2 style={{ margin: 0 }}>{nombre(l)} <span className="muted small">{code(l.id)}</span></h2>
            <p className="small muted" style={{ margin: '4px 0 10px' }}>De <Link href={`${BASE}&biz=${l.business_id}`}>{l.b_name}</Link> · publicada {dia(l.published_at ?? l.created_at)} · {l.bumped_at ? `último refresh ${fecha(l.bumped_at)}` : 'nunca se subió'}{l.paid_until ? ` · aviso pago hasta ${dia(l.paid_until)}` : ''}</p>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="pub-tag">{rows.length} refresh en total</span>
              <span className="pub-tag">{rows.filter((r) => r.ts >= ms).length} este mes</span>
              {['activa', 'reservada'].includes(l.status) && <SubirAhora id={l.id} back={back} />}
              {l.paid_until != null && <form action={extendPaid}><input type="hidden" name="id" value={l.id} /><Hidden back={back} /><button className="btn sm btn-line">+30 días de aviso</button></form>}
              <Link className="btn sm btn-line" href={`/propiedad/${PUBLIC_OFFSET + l.id}`} target="_blank">Ver</Link>
            </div>
          </div>
        ) : <p className="muted">Esa propiedad ya no existe. Queda el historial:</p>}
        <h3>Historial de refresh</h3>
        <LogTable rows={rows} showItem={false} showBiz={false} back={back} />
      </section>
    );
  }

  // ——— Un negocio ———
  if (biz && Number(biz)) {
    const id = Number(biz);
    const back = `${BASE}&biz=${id}`;
    const b = db().prepare('SELECT id, name, plan, kind FROM businesses WHERE id = ?').get(id) as { id: number; name: string; plan: string; kind: string } | undefined;
    if (!b) return <p className="muted">Ese negocio no existe. <Link href={BASE}>Volver</Link></p>;
    const bal = bumpBalance(b);
    const items = db().prepare(
      `SELECT l.id, l.title, l.tipo, l.status, l.bumped_at, COUNT(k.id) n, SUM(k.ts >= ?) mes FROM listings l LEFT JOIN bumps k ON k.listing_id = l.id
       WHERE l.business_id = ? GROUP BY l.id ORDER BY (l.bumped_at IS NULL), l.bumped_at DESC, l.id DESC LIMIT 300`,
    ).all(ms, id) as { id: number; title: string | null; tipo: string; status: string; bumped_at: number | null; n: number; mes: number | null }[];
    const rows = db().prepare(`${LOG_SQL} WHERE k.business_id = ? ORDER BY k.ts DESC LIMIT 100`).all(id) as Log[];
    const total = (db().prepare('SELECT COUNT(*) n FROM bumps WHERE business_id = ?').get(id) as { n: number }).n;
    return (
      <section>
        {msg}
        <p className="small"><Link href={BASE}>← Todos los negocios</Link></p>
        <div className="card" style={{ padding: 16, marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>{b.name}</h2>
          <p className="small muted" style={{ margin: '4px 0 10px' }}>Plan {b.plan} · espera entre refresh de la misma propiedad: {bal.cooldownH} h</p>
          <div className="pub-kpis" style={{ marginBottom: 10 }}>
            <div className="pub-kpi"><b>{bal.usedPlan}/{bal.included}</b><span>Del plan usados este mes</span></div>
            <div className="pub-kpi"><b>{bal.extra}</b><span>Comprados / regalados sin usar</span></div>
            <div className="pub-kpi"><b>{bal.total}</b><span>Le quedan para usar</span></div>
            <div className="pub-kpi"><b>{total}</b><span>Refresh en total</span></div>
          </div>
          <div className="row" style={{ gap: 8 }}><span className="small">Regalarle refresh:</span><Regalar biz={b.id} back={back} /></div>
        </div>
        <h3>Por aviso</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Aviso</th><th>Estado</th><th>Último refresh</th><th>Este mes</th><th>Total</th><th></th></tr></thead>
            <tbody>
              {items.map((l) => (
                <tr key={l.id}>
                  <td><Link href={`${BASE}&item=${l.id}`}><b>{nombre(l)}</b></Link> <span className="muted small">{code(l.id)}</span></td>
                  <td className="small">{l.status}</td>
                  <td className="small">{l.bumped_at ? fecha(l.bumped_at) : '—'}</td>
                  <td>{l.mes ?? 0}</td>
                  <td>{l.n}</td>
                  <td>{['activa', 'reservada'].includes(l.status) && <SubirAhora id={l.id} back={back} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>Historial</h3>
        <LogTable rows={rows} showBiz={false} back={back} />
      </section>
    );
  }

  // ——— General ———
  const k = db().prepare("SELECT COUNT(*) n, SUM(source='plan') plan, SUM(source='extra') extra, SUM(source='admin') admin FROM bumps WHERE ts >= ?").get(ms) as Record<string, number | null>;
  const k7 = (db().prepare('SELECT COUNT(*) n FROM bumps WHERE ts >= ?').get(t - 7 * DAY) as { n: number }).n;
  const bizs = db().prepare(
    `SELECT b.id, b.name, b.plan, b.bump_credits, COUNT(k.id) n, SUM(k.ts >= ?) mes, MAX(k.ts) last FROM businesses b
     LEFT JOIN bumps k ON k.business_id = b.id WHERE b.kind IN ('inmobiliaria','particular') AND b.status = 'activo'
     GROUP BY b.id ORDER BY (MAX(k.ts) IS NULL), MAX(k.ts) DESC, b.name LIMIT 200`,
  ).all(ms) as { id: number; name: string; plan: string; bump_credits: number; n: number; mes: number | null; last: number | null }[];
  const top = db().prepare(
    `SELECT l.id, l.title, l.tipo, l.status, b.name b_name, b.id b_id, COUNT(k.id) n, MAX(k.ts) last FROM bumps k JOIN listings l ON l.id = k.listing_id
     JOIN businesses b ON b.id = l.business_id WHERE k.ts >= ? GROUP BY l.id ORDER BY n DESC, last DESC LIMIT 20`,
  ).all(ms) as { id: number; title: string | null; tipo: string; status: string; b_name: string; b_id: number; n: number; last: number }[];
  const log = db().prepare(`${LOG_SQL} ORDER BY k.ts DESC LIMIT 50`).all() as Log[];
  const vencen = db().prepare(
    `SELECT l.id, l.title, l.tipo, l.status, l.paid_until, b.name b_name, b.id b_id FROM listings l JOIN businesses b ON b.id = l.business_id
     WHERE l.paid_until IS NOT NULL AND (l.status = 'vencida' OR (l.status IN ('activa','reservada','revision') AND l.paid_until < ?))
     ORDER BY l.paid_until LIMIT 100`,
  ).all(t + 7 * DAY) as { id: number; title: string | null; tipo: string; status: string; paid_until: number; b_name: string; b_id: number }[];

  return (
    <section>
      {msg}
      <p className="small muted" style={{ marginTop: 0 }}>Refresh = &quot;subir al principio&quot;: la propiedad vuelve arriba en las búsquedas como si fuera nueva. Los del plan se renuevan cada mes; los comprados o regalados no vencen.</p>
      <div className="pub-kpis">
        <div className="pub-kpi"><b>{k.n ?? 0}</b><span>Refresh este mes</span></div>
        <div className="pub-kpi"><b>{k7}</b><span>Últimos 7 días</span></div>
        <div className="pub-kpi"><b>{k.plan ?? 0}</b><span>Del plan</span></div>
        <div className="pub-kpi"><b>{k.extra ?? 0}</b><span>Comprados</span></div>
        <div className="pub-kpi"><b>{k.admin ?? 0}</b><span>Regalos inmoya</span></div>
        <div className="pub-kpi"><b>{vencen.length}</b><span>Avisos por vencer o vencidos</span></div>
      </div>

      <h3>Avisos pagos por vencer (7 días) y vencidos</h3>
      {vencen.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Aviso</th><th>De</th><th>Vence</th><th></th></tr></thead>
            <tbody>
              {vencen.map((l) => (
                <tr key={l.id}>
                  <td><Link href={`${BASE}&item=${l.id}`}><b>{nombre(l)}</b></Link> <span className="muted small">{code(l.id)}</span></td>
                  <td><Link href={`${BASE}&biz=${l.b_id}`}>{l.b_name}</Link></td>
                  <td className="small">{l.status === 'vencida' || l.paid_until < t ? <span className="pub-tag warn">Venció {dia(l.paid_until)}</span> : dia(l.paid_until)}</td>
                  <td><form action={extendPaid}><input type="hidden" name="id" value={l.id} /><Hidden back={BASE} /><button className="btn sm btn-line" title="Suma 30 días sin cobrar y la vuelve a activar si estaba vencida">+30 días</button></form></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted small">Ningún aviso pago vence en los próximos 7 días.</p>}

      <h3>Por negocio</h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Negocio</th><th>Plan</th><th>Este mes</th><th>Total</th><th>Sin usar (comprados)</th><th>Último</th><th>Regalar</th></tr></thead>
          <tbody>
            {bizs.map((b) => (
              <tr key={b.id}>
                <td><Link href={`${BASE}&biz=${b.id}`}><b>{b.name}</b></Link></td>
                <td className="small">{b.plan}</td>
                <td>{b.mes ?? 0}</td>
                <td>{b.n}</td>
                <td>{b.bump_credits}</td>
                <td className="small">{b.last ? fecha(b.last) : '—'}</td>
                <td><Regalar biz={b.id} back={BASE} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Avisos más subidos este mes</h3>
      {top.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Aviso</th><th>De</th><th>Refresh</th><th>Último</th><th></th></tr></thead>
            <tbody>
              {top.map((l) => (
                <tr key={l.id}>
                  <td><Link href={`${BASE}&item=${l.id}`}><b>{nombre(l)}</b></Link> <span className="muted small">{code(l.id)}</span></td>
                  <td><Link href={`${BASE}&biz=${l.b_id}`}>{l.b_name}</Link></td>
                  <td>{l.n}</td>
                  <td className="small">{fecha(l.last)}</td>
                  <td>{['activa', 'reservada'].includes(l.status) && <SubirAhora id={l.id} back={BASE} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="muted small">Nadie usó refresh este mes.</p>}

      <h3>Últimos 50 refresh</h3>
      <LogTable rows={log} back={BASE} />
    </section>
  );
}
