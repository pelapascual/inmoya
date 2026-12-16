import Link from 'next/link';
import { Fragment } from 'react';
import { db, getSetting } from '@/lib/server/db';
import { setGestion, updateBusiness, viewAs } from '@/lib/server/actions/admin';
import { DEFAULT_PLANS, kindLabel, type Plan } from '@/lib/plans';
import { parseJSON } from '@/lib/server/listings';
import { ZONES } from '@/lib/data';
import { ZonaPick, zonaName, zonasOf } from '@/components/admin/ZonaPick';
import { adminSendInvite } from '@/lib/server/actions/negocio-admin';
import { INV_MSG, invitesByBiz } from '@/lib/server/invite';

type B = { id: number; name: string; slug: string; kind: string; plan: string; verified: number; status: string; created_at: number; email: string; whatsapp: string | null; props: number; leads: number; gestion_status: string | null; gestion_until: number | null; zones: string; lz: string | null; import_off: number; consent_ts: number | null };
type SP = { q?: string; kind?: string; zona?: string | string[]; agrupar?: string; inv?: string };

const GES: Record<string, string> = { prueba: 'Prueba gratis', activa: 'Abono pago', cortesia: 'De regalo', baja: 'Dada de baja' };

/** Las categorías del filtro, en el orden en que se muestran. "gestion" son los que solo usan inmoya Gestión. */
const CATS: { id: string; label: string }[] = [
  { id: 'inmobiliaria', label: 'Inmobiliarias' },
  { id: 'comercio', label: 'Comercios' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'particular', label: 'Dueños directos' },
  { id: 'gestion', label: 'Solo Gestión' },
];
const catLabel = (k: string) => CATS.find((c) => c.id === k)?.label ?? kindLabel(k);
const MAX = 1000;

export default async function Negocios({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const kind = CATS.some((c) => c.id === sp.kind) ? sp.kind! : '';
  const zonas = zonasOf(Array.isArray(sp.zona) ? sp.zona.join(',') : sp.zona);
  const agrupar = sp.agrupar === 'zona' || sp.agrupar === 'no' ? sp.agrupar : 'categoria';
  const invMsg = sp.inv ? INV_MSG[sp.inv] : undefined;
  // Cuentas que creó el super admin y todavía no eligieron contraseña: se les puede mandar (o reenviar) la invitación.
  const noPass = new Set((db().prepare('SELECT b.id FROM businesses b JOIN users u ON u.id = b.owner_id WHERE u.pass IS NULL AND u.google_sub IS NULL').all() as { id: number }[]).map((r) => r.id));
  const invites = invitesByBiz();
  const invite = (id: number) => {
    if (!noPass.has(id)) return null;
    const i = invites.get(id);
    return (
      <form action={adminSendInvite} title={i?.sent ? `Última invitación: ${new Date(i.ts).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}` : 'Todavía no elige contraseña'}>
        <input type="hidden" name="id" value={id} /><button className="btn sm btn-line">{i?.sent ? 'Reenviar invitación' : 'Enviar invitación'}</button>
      </form>
    );
  };
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);

  // Zona: las que eligió el negocio o donde tiene algo publicado.
  const zw = zonas.length ? `AND (${zonas.map(() => `(b.zones LIKE ? OR EXISTS (SELECT 1 FROM listings x WHERE x.business_id = b.id AND x.zona = ?))`).join(' OR ')})` : '';
  const zargs = zonas.flatMap((z) => [`%"${z}"%`, z]);
  const base = `FROM businesses b JOIN users u ON u.id = b.owner_id
     WHERE (? = '' OR b.name LIKE ? OR u.email LIKE ? OR b.cuit LIKE ?) ${zw}`;
  const bargs = [q, `%${q}%`, `%${q}%`, `%${q}%`, ...zargs];
  const counts = Object.fromEntries((db().prepare(`SELECT b.kind, COUNT(*) n ${base} GROUP BY b.kind`).all(...bargs) as { kind: string; n: number }[]).map((r) => [r.kind, r.n]));
  const total = Object.values(counts).reduce((a, n) => a + n, 0);
  const rows = db().prepare(
    `SELECT b.id, b.name, b.slug, b.kind, b.plan, b.verified, b.status, b.created_at, u.email, b.whatsapp, b.gestion_status, b.gestion_until, b.zones, b.import_off,
       (SELECT GROUP_CONCAT(DISTINCT zona) FROM listings WHERE business_id = b.id) lz,
       (SELECT MAX(ts) FROM import_consents WHERE business_id = b.id) consent_ts,
       (SELECT COUNT(*) FROM listings WHERE business_id = b.id AND status = 'activa') props,
       (SELECT COUNT(*) FROM leads WHERE business_id = b.id) leads
     ${base} AND (? = '' OR b.kind = ?) ORDER BY b.created_at DESC LIMIT ${MAX}`,
  ).all(...bargs, kind, kind) as unknown as B[];

  const zonesOfBiz = (b: B) => [...new Set([...parseJSON<string[]>(b.zones ?? '', []), ...(b.lz ?? '').split(',').filter(Boolean)])];
  // Grupos: por categoría (en el orden de CATS), por zona (la primera que coincide con el filtro, o la primera que trabaja) o uno solo.
  const groups: { key: string; label: string; rows: B[] }[] = [];
  const push = (key: string, label: string, b: B) => {
    const g = groups.find((x) => x.key === key);
    if (g) g.rows.push(b); else groups.push({ key, label, rows: [b] });
  };
  for (const b of rows) {
    if (agrupar === 'categoria') push(b.kind, catLabel(b.kind), b);
    else if (agrupar === 'zona') {
      const zs = zonesOfBiz(b);
      const z = zs.find((x) => zonas.includes(x)) ?? zs[0];
      push(z ?? '', z ? zonaName(z) : 'Sin zona cargada', b);
    } else push('', '', b);
  }
  const order = (k: string) => {
    const i = agrupar === 'categoria' ? CATS.findIndex((c) => c.id === k) : ZONES.findIndex((z) => z.id === k);
    return i < 0 ? 999 : i;
  };
  groups.sort((a, b) => order(a.key) - order(b.key));

  const link = (patch: Partial<Record<keyof SP, string>>) => {
    const u = new URLSearchParams();
    const v = { q, kind, zona: zonas.join(','), agrupar: agrupar === 'categoria' ? '' : agrupar, ...patch };
    for (const [k, x] of Object.entries(v)) if (x) u.set(k, x);
    return '/admin/negocios' + (u.toString() ? '?' + u : '');
  };
  const filtered = !!(q || zonas.length || kind);
  const COLS = 9;
  const sel = (b: B, field: string, value: string, opts: [string, string][]) => (
    <form action={updateBusiness} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
      <input type="hidden" name="id" value={b.id} /><input type="hidden" name="field" value={field} />
      <select name="value" defaultValue={value} className="inp" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label={field}>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <button className="btn sm btn-line" style={{ minHeight: 34 }}>OK</button>
    </form>
  );
  return (
    <>
      <div className="ap-head">
        <div><h1>Negocios</h1><p>Todos: inmobiliarias, comercios, servicios, dueños directos y los que usan solo Gestión. Cambiá plan, verificación, importador o entrá a su panel para ayudarlos.</p></div>
        <Link className="btn btn-primary" href="/admin/negocios/nuevo">+ Crear negocio</Link>
      </div>
      {invMsg && <div className={invMsg[0]} role="status">{invMsg[1]}</div>}
      <section className="card">
        <form className="pub-filters">
          {kind && <input type="hidden" name="kind" value={kind} />}
          <input className="inp" name="q" defaultValue={q} placeholder="Buscar por nombre, email o CUIT" aria-label="Buscar" />
          <ZonaPick sel={zonas} />
          <select className="inp" name="agrupar" defaultValue={agrupar} aria-label="Agrupar">
            <option value="categoria">Agrupar por categoría</option><option value="zona">Agrupar por zona</option><option value="no">Sin agrupar (más nuevos primero)</option>
          </select>
          <button className="btn btn-primary sm">Filtrar</button>
          {filtered && <Link className="btn sm btn-line" href="/admin/negocios">Limpiar</Link>}
        </form>
        <nav className="pub-tabs" style={{ margin: '12px 0 8px' }} aria-label="Categoría">
          <Link href={link({ kind: '' })} aria-current={!kind ? 'page' : undefined}>Todos<span>{total}</span></Link>
          {CATS.map((c) => <Link key={c.id} href={link({ kind: c.id })} aria-current={kind === c.id ? 'page' : undefined}>{c.label}<span>{counts[c.id] ?? 0}</span></Link>)}
        </nav>
        <p className="small muted" style={{ margin: '0 0 10px' }}>
          {rows.length} {filtered ? 'encontrados' : 'en total'}{zonas.length ? ` en ${zonas.map(zonaName).join(', ')} (por las zonas que eligieron o donde publican)` : ''}.
          {rows.length >= MAX ? ` Se muestran los ${MAX} más nuevos: filtrá para ver el resto.` : ''}
        </p>
        {!rows.length ? (filtered
          ? <div className="empty"><strong>No hay negocios con ese filtro</strong><span><Link href="/admin/negocios">Ver todos</Link></span></div>
          : <div className="empty"><strong>Todavía no se sumó ningún negocio</strong><span>Compartí inmoya.com.ar/sumate con las inmobiliarias.</span></div>) : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Negocio</th><th>Plan</th><th>Verificado</th><th>Cuenta</th><th>Publicadas</th><th>Consultas</th><th>Importador</th><th>inmoya Gestión</th><th></th></tr></thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.key || '-'}>
                {agrupar !== 'no' && <tr className="tbl-group"><th colSpan={COLS}>{g.label} <span className="muted" style={{ fontWeight: 400 }}>({g.rows.length})</span></th></tr>}
                {g.rows.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.name}</b><div className="small muted">{kindLabel(b.kind)} · {b.email}{b.whatsapp ? ' · ' + b.whatsapp : ''}</div><div className="tiny muted">Zonas: {zonesOfBiz(b).map(zonaName).join(', ') || 'sin cargar'}</div><div className="tiny muted">Alta {new Date(b.created_at).toLocaleDateString('es-AR')}</div></td>
                  <td>{sel(b, 'plan', b.plan, plans.map((p) => [p.id, p.name] as [string, string]))}</td>
                  <td>{sel(b, 'verified', String(b.verified), [['0', 'No'], ['1', 'Sí']])}</td>
                  <td>{sel(b, 'status', b.status, [['activo', 'Activo'], ['suspendido', 'Suspendido']])}</td>
                  <td>{b.props}</td><td>{b.leads}</td>
                  <td>
                    {sel(b, 'import', b.import_off ? 'off' : 'on', [['on', 'Prendido'], ['off', 'Apagado']])}
                    <div className="tiny muted" style={{ marginTop: 4 }}>{b.consent_ts ? `Aceptó responsabilidad: ${new Date(b.consent_ts).toLocaleDateString('es-AR')}` : 'Nunca importó'}</div>
                  </td>
                  <td>
                    <div className="small" style={{ marginBottom: 4 }}>{b.gestion_status ? <><b>{GES[b.gestion_status] ?? b.gestion_status}</b>{b.gestion_until ? ` hasta ${new Date(b.gestion_until).toLocaleDateString('es-AR')}` : b.gestion_status === 'cortesia' ? ' sin vencimiento' : ''}</> : <span className="muted">No la tiene</span>}</div>
                    <form action={setGestion} className="row" style={{ gap: 4, flexWrap: 'wrap', maxWidth: 220 }}>
                      <input type="hidden" name="id" value={b.id} />
                      <select name="mode" className="inp" defaultValue="cortesia" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Gestión">
                        <option value="cortesia">Regalar</option><option value="prueba">Prueba gratis</option><option value="activa">Abono pago</option><option value="no">Sacar</option>
                      </select>
                      <select name="months" className="inp" defaultValue="0" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Por cuánto (solo para regalar)">
                        <option value="0">Sin vencimiento</option><option value="1">1 mes</option><option value="3">3 meses</option><option value="6">6 meses</option><option value="12">12 meses</option>
                      </select>
                      <button className="btn sm btn-line" style={{ minHeight: 34 }}>OK</button>
                    </form>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
                      {b.kind !== 'gestion' && <form action={viewAs}><input type="hidden" name="id" value={b.id} /><button className="btn sm btn-dark">Ver como negocio</button></form>}
                      {b.gestion_status && <form action={viewAs}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="next" value="/gestion" /><button className="btn sm btn-dark">Abrir su Gestión</button></form>}
                      {b.kind !== 'gestion' && <a className="btn sm btn-line" href={`/inmobiliaria/${b.slug}`} target="_blank">Página</a>}
                      {invite(b.id)}
                    </div>
                  </td>
                </tr>
                ))}
                </Fragment>
              ))}
            </tbody>
          </table></div>
        )}
      </section>
    </>
  );
}
