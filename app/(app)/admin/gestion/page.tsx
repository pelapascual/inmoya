import Link from 'next/link';
import { db } from '@/lib/server/db';
import { gestionBonusOf, gestionPrice, gestionPriceFor, money } from '@/lib/server/billing';
import { giftGestionMonths, setGestion, viewAs } from '@/lib/server/actions/admin';
import { kindLabel } from '@/lib/plans';

export const metadata = { title: 'Clientes de inmoya Gestión' };

// Todos los que tienen (o tuvieron) inmoya Gestión: quién la usa, cuánto, qué abono tiene y cuánto paga por mes.
type R = {
  id: number; name: string; kind: string; email: string | null; settings: string; gestion_status: string | null; gestion_until: number | null; created_at: number;
  owner: string; admins: string | null; units: number; contracts: number; people: number; last: number | null;
};

const EST: Record<string, string> = { prueba: 'Prueba gratis', activa: 'Abono pago', cortesia: 'De regalo', baja: 'Dada de baja' };
const OK: Record<string, string> = { 'ya-regalo': 'Ya la tiene de regalo sin vencimiento: no hace falta sumarle meses.' };
const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : '—');

export default async function GestionClientes({ searchParams }: { searchParams: Promise<{ ok?: string; f?: string }> }) {
  const sp = await searchParams;
  const t = Date.now();
  const rows = db().prepare(
    `SELECT b.id, b.name, b.kind, b.email, b.settings, b.gestion_status, b.gestion_until, b.created_at, u.email owner,
       (SELECT GROUP_CONCAT(x.email, ', ') FROM business_admins a JOIN users x ON x.id = a.user_id WHERE a.business_id = b.id) admins,
       (SELECT COUNT(*) FROM g_units WHERE business_id = b.id) units,
       (SELECT COUNT(*) FROM g_contracts WHERE business_id = b.id AND status = 'vigente') contracts,
       (SELECT COUNT(*) FROM g_people WHERE business_id = b.id) people,
       MAX(COALESCE((SELECT MAX(ts) FROM g_msgs WHERE business_id = b.id), 0), COALESCE((SELECT MAX(created_at) FROM g_contracts WHERE business_id = b.id), 0),
           COALESCE((SELECT MAX(created_at) FROM g_bills WHERE business_id = b.id), 0), COALESCE((SELECT MAX(paid_at) FROM g_rents WHERE business_id = b.id), 0)) last
     FROM businesses b JOIN users u ON u.id = b.owner_id
     WHERE b.gestion_status IS NOT NULL OR b.kind = 'gestion'
     ORDER BY units DESC, b.name COLLATE NOCASE`,
  ).all() as unknown as R[];
  const gp = gestionPrice();
  const view = rows.map((b) => {
    const forever = b.gestion_status === 'cortesia' && !b.gestion_until;
    const active = !!b.gestion_status && (forever || (b.gestion_until ?? 0) + (b.gestion_status === 'activa' ? 10 * 864e5 : 0) > t);
    const price = gestionPriceFor(b.settings);
    const later = b.gestion_status === 'activa' && active ? price.final : 0;
    // Con meses regalados (o pagados por adelantado) hoy no paga: el cierre no genera la cuota.
    const pays = later && (b.gestion_until ?? 0) > t + 20 * 864e5 ? 0 : later;
    return { b, active, forever, pays, later, bonus: gestionBonusOf(b.settings), gift: (() => { try { return (JSON.parse(b.settings || '{}') as { ggift?: { months: number; until: number } }).ggift; } catch { return undefined; } })() };
  });
  const f = ['activos', 'pagos', 'prueba', 'regalo', 'vencidos'].includes(sp.f ?? '') ? sp.f! : 'todos';
  const shown = view.filter((v) =>
    f === 'activos' ? v.active : f === 'pagos' ? v.active && v.b.gestion_status === 'activa' : f === 'prueba' ? v.active && v.b.gestion_status === 'prueba'
      : f === 'regalo' ? v.active && v.b.gestion_status === 'cortesia' : f === 'vencidos' ? !v.active : true);
  const n = (fn: (v: (typeof view)[number]) => boolean) => view.filter(fn).length;
  const kpi = {
    activos: n((v) => v.active), pagos: n((v) => v.active && v.b.gestion_status === 'activa'), prueba: n((v) => v.active && v.b.gestion_status === 'prueba'),
    regalo: n((v) => v.active && v.b.gestion_status === 'cortesia'), vencidos: n((v) => !v.active), mes: view.reduce((a, v) => a + v.pays, 0),
    units: view.filter((v) => v.active).reduce((a, v) => a + v.b.units, 0), contracts: view.filter((v) => v.active).reduce((a, v) => a + v.b.contracts, 0),
  };
  const sm = { minHeight: 32, padding: '2px 8px', fontSize: 13, width: 'auto' } as const;
  const okMsg = sp.ok?.startsWith('meses-') ? `Listo, le sumamos ${sp.ok.slice(6)} ${sp.ok === 'meses-1' ? 'mes' : 'meses'} de regalo.` : sp.ok ? OK[sp.ok] : undefined;
  return (
    <>
      <div className="ap-head">
        <div><h1>Clientes de inmoya Gestión</h1><p>Quién la tiene, cuánto la usa, qué abono tiene y cuánto paga por mes. Desde acá le cambiás el abono o le regalás meses. El abono hoy sale {money(gp.final)} por mes.</p></div>
        <div className="row"><Link className="btn btn-line" href="/admin/bonificaciones#gestion">Bonificar con un %</Link><Link className="btn btn-primary" href="/admin/negocios/nuevo">+ Crear cuenta</Link></div>
      </div>
      {okMsg && <div className="okmsg" role="status">{okMsg}</div>}
      <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
        {([['Activos', kpi.activos], ['Pagan', kpi.pagos], ['En prueba', kpi.prueba], ['De regalo', kpi.regalo], ['Entra por mes', money(kpi.mes)], ['Propiedades', kpi.units], ['Contratos vigentes', kpi.contracts]] as [string, string | number][]).map(([k, v]) => (
          <div key={k} className="card" style={{ padding: 14 }}><div className="small muted">{k}</div><b style={{ fontSize: 22 }}>{v}</b></div>
        ))}
      </div>
      <nav className="row" aria-label="Filtrar" style={{ gap: 6, flexWrap: 'wrap' }}>
        {([['todos', `Todos (${view.length})`], ['activos', `Activos (${kpi.activos})`], ['pagos', `Pagan (${kpi.pagos})`], ['prueba', `En prueba (${kpi.prueba})`], ['regalo', `De regalo (${kpi.regalo})`], ['vencidos', `Vencidos o de baja (${kpi.vencidos})`]] as [string, string][]).map(([id, l]) => (
          <Link key={id} href={id === 'todos' ? '/admin/gestion' : `/admin/gestion?f=${id}`} className={`btn sm ${f === id ? 'btn-dark' : 'btn-line'}`}>{l}</Link>
        ))}
      </nav>
      <section className="card">
        {!shown.length ? <div className="empty"><strong>No hay nadie acá</strong><span>Cuando alguien prueba o contrata inmoya Gestión, aparece en esta lista.</span></div> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Cliente y usuarios</th><th className="num">Propiedades</th><th className="num">Contratos</th><th>Último uso</th><th>Abono</th><th className="num">Paga por mes</th><th>Cambiar abono</th><th>Regalar meses</th><th /></tr></thead>
            <tbody>{shown.map(({ b, active, forever, pays, later, bonus, gift }) => (
              <tr key={b.id} style={active ? undefined : { opacity: 0.6 }}>
                <td><b>{b.name}</b><div className="tiny muted">{b.kind === 'gestion' ? 'Solo Gestión' : kindLabel(b.kind)} · alta {d(b.created_at)}</div>
                  <div className="small">{b.owner}{b.admins ? <span className="muted">, {b.admins}</span> : null}</div></td>
                <td className="num">{b.units}</td>
                <td className="num">{b.contracts}<div className="tiny muted">{b.people} personas</div></td>
                <td className="small">{b.last ? d(b.last) : <span className="muted">Nunca</span>}</td>
                <td className="small"><b>{b.gestion_status ? EST[b.gestion_status] ?? b.gestion_status : 'Sin Gestión'}</b>{!active && b.gestion_status && b.gestion_status !== 'baja' ? ' · vencida' : ''}
                  <div className="muted">{forever ? 'sin vencimiento' : b.gestion_until ? `hasta ${d(b.gestion_until)}` : ''}</div>
                  {bonus && bonus.pct < 100 && <div className="muted">{bonus.pct}% bonificado</div>}
                  {gift && gift.until > t && <div className="muted">{gift.months} {gift.months === 1 ? 'mes' : 'meses'} de regalo</div>}</td>
                <td className="num">{pays ? money(pays) : <span className="muted">$ 0</span>}{!pays && later ? <div className="tiny muted">después {money(later)}</div> : null}</td>
                <td>
                  <form action={setGestion} className="row" style={{ gap: 4, flexWrap: 'wrap', maxWidth: 230 }}>
                    <input type="hidden" name="id" value={b.id} />
                    <select name="mode" className="inp" defaultValue={b.gestion_status === 'cortesia' ? 'cortesia' : b.gestion_status === 'prueba' ? 'prueba' : 'activa'} style={sm} aria-label="Abono">
                      <option value="activa">Abono pago</option><option value="prueba">Prueba gratis</option><option value="cortesia">De regalo</option><option value="no">Sacar</option>
                    </select>
                    <select name="months" className="inp" defaultValue="0" style={sm} aria-label="Por cuánto (solo de regalo)">
                      <option value="0">Sin vencimiento</option><option value="1">1 mes</option><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option>
                    </select>
                    <button className="btn sm btn-line" style={{ minHeight: 32 }}>OK</button>
                  </form>
                </td>
                <td>
                  {forever ? <span className="small muted">Ya es de regalo</span> : (
                    <form action={giftGestionMonths} className="row" style={{ gap: 4 }}>
                      <input type="hidden" name="id" value={b.id} />
                      <select name="months" className="inp" defaultValue="1" style={sm} aria-label="Meses de regalo">{[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>+{m} {m === 1 ? 'mes' : 'meses'}</option>)}</select>
                      <button className="btn sm btn-primary" style={{ minHeight: 32 }}>Regalar</button>
                    </form>
                  )}
                </td>
                <td><div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <form action={viewAs}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="next" value="/gestion" /><button className="btn sm btn-dark">Abrir su Gestión</button></form>
                  <Link className="btn sm btn-line" href={`/admin/bonificaciones?biz=${b.id}#gestion`}>Bonificar %</Link>
                </div></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>Regalar meses los suma a lo que ya tiene: si paga el abono, esos meses no se le cobran; si estaba en prueba, se la alarga; si no la tenía, queda de regalo por esos meses.</p>
      </section>
    </>
  );
}
