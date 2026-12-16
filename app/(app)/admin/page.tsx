import Link from 'next/link';
import { db, getSetting } from '@/lib/server/db';
import { requireAdmin } from '@/lib/server/auth';
import { daily, kpis, siteTotals } from '@/lib/server/stats';
import { Cols, HBars, Kpi, delta } from '@/components/app/Charts';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { ZONES, zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';
import { founderSlots } from '@/lib/server/launch';
import { money } from '@/lib/gestion';
import { adminMenu } from '@/lib/server/admin-menu';
import { AdminBoard, type Layout, type Widget } from '@/components/app/AdminBoard';

// Home del super admin: tablero de widgets. Cada uno se arma acá; el orden, tamaño y cuáles se ven los elige cada admin.
export default async function AdminHome() {
  const u = await requireAdmin();
  const n = (sql: string, ...a: (string | number)[]) => (db().prepare(sql).get(...a) as { n: number }).n;
  const since30 = Date.now() - 30 * 864e5;
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const byPlan = db().prepare("SELECT plan, COUNT(*) n FROM businesses WHERE status = 'activo' GROUP BY plan").all() as { plan: string; n: number }[];
  const mrr = byPlan.reduce((a, r) => a + (plans.find((p) => p.id === r.plan)?.price ?? 0) * r.n, 0);
  const k = kpis({ days: 30 });
  const site = siteTotals(30);
  const zoneRows = ZONES.map((z) => ({
    z,
    ofer: n("SELECT COUNT(*) n FROM listings WHERE zona = ? AND status = 'activa'", z.id),
    dem: n("SELECT COUNT(*) n FROM events WHERE type IN ('stage_zone','zone_card') AND name = ? AND ts >= ?", z.id, since30),
  }));
  const zn = (z: string) => { try { return zoneName(z as ZoneId); } catch { return z; } };
  const leads = db().prepare('SELECT l.name, l.ts, b.name biz FROM leads l JOIN businesses b ON b.id = l.business_id ORDER BY l.ts DESC LIMIT 6').all() as { name: string; ts: number; biz: string }[];
  const nuevos = db().prepare('SELECT name, kind, created_at FROM businesses ORDER BY created_at DESC LIMIT 6').all() as { name: string; kind: string; created_at: number }[];
  const tas = db().prepare('SELECT tipo, zona, m2, name, ts FROM tasaciones ORDER BY ts DESC LIMIT 6').all() as { tipo: string; zona: string; m2: number; name: string; ts: number }[];
  const pend = db().prepare("SELECT COALESCE(SUM(amount),0) s, COUNT(*) n FROM charges WHERE status IN ('pendiente','informado','rechazado')").get() as { s: number; n: number };
  const paid30 = (db().prepare("SELECT COALESCE(SUM(amount),0) s FROM charges WHERE status = 'pagado' AND paid_at >= ?").get(since30) as { s: number }).s;
  const bon = db().prepare("SELECT COALESCE(SUM(CASE WHEN canje > 0 THEN 0 ELSE list_price - cash END),0) b, COALESCE(SUM(canje),0) c FROM bonus_log WHERE ts >= ?").get(since30) as { b: number; c: number };
  const fs = founderSlots();
  const d = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'America/Argentina/Buenos_Aires' });
  const big = (v: number) => '$ ' + (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' M' : v.toLocaleString('es-AR'));
  const List = ({ rows, empty, href }: { rows: React.ReactNode[]; empty: string; href: string }) => (
    <>{rows.length ? <ul className="bw-list">{rows}</ul> : <p className="small muted" style={{ margin: 0 }}>{empty}</p>}<Link href={href} className="small">Ver todo →</Link></>
  );

  const widgets: Widget[] = [
    { id: 'negocios', title: 'Negocios activos', def: 's', node: <Kpi k="Negocios activos" n={n("SELECT COUNT(*) n FROM businesses WHERE status = 'activo'")} d={`+${n('SELECT COUNT(*) n FROM businesses WHERE created_at >= ?', since30)} este mes`} /> },
    { id: 'props', title: 'Propiedades publicadas', def: 's', node: <Kpi k="Propiedades publicadas" n={n("SELECT COUNT(*) n FROM listings WHERE status = 'activa'")}><span className="small muted">{n("SELECT COUNT(*) n FROM listings WHERE status = 'activa' AND op = 'venta'")} venta · {n("SELECT COUNT(*) n FROM listings WHERE status = 'activa' AND op = 'alquiler'")} alquiler</span></Kpi> },
    { id: 'consultas', title: 'Consultas a negocios', def: 's', node: <Kpi k="Consultas a negocios (30 días)" n={n('SELECT COUNT(*) n FROM leads WHERE ts >= ?', since30)} /> },
    { id: 'personas', title: 'Personas en el sitio', def: 's', node: <Kpi k="Personas en el sitio (30 días)" n={site.people} /> },
    { id: 'mrr', title: 'Ingreso mensual de lista', def: 's', node: <Kpi k="Ingreso mensual de lista" n={big(mrr)}><span className="small muted">Antes de promociones</span></Kpi> },
    { id: 'cobrado', title: 'Cobrado y por cobrar', def: 's', node: <Kpi k="Cobrado en 30 días" n={big(paid30)}><span className="small muted">Por cobrar: {big(pend.s)} ({pend.n})</span></Kpi> },
    { id: 'pendientes', title: 'Para revisar hoy', def: 'm', node: (
      <section className="card"><h2>Para revisar hoy</h2><div className="bw-todo">
        <Link href="/admin/moderacion"><b>{n("SELECT COUNT(*) n FROM listings WHERE status = 'revision'")}</b> avisos en moderación</Link>
        <Link href="/admin/cobros"><b>{n("SELECT COUNT(*) n FROM charges WHERE status = 'informado'")}</b> comprobantes de pago</Link>
        <Link href="/admin/negocios"><b>{n('SELECT COUNT(*) n FROM businesses WHERE verified = 0 AND cuit IS NOT NULL')}</b> negocios por verificar</Link>
        <Link href="/admin/resenas"><b>{n("SELECT COUNT(*) n FROM reviews WHERE status = 'pendiente'")}</b> reseñas por aprobar</Link>
        <Link href="/admin/opiniones"><b>{n("SELECT COUNT(*) n FROM site_reviews WHERE status = 'pendiente'")}</b> opiniones de inmoya por aprobar</Link>
      </div></section>
    ) },
    { id: 'visitas', title: 'Visitas a fichas por día', def: 'm', node: <section className="card"><h2>Visitas a fichas por día</h2><p className="small muted" style={{ margin: 0 }}>{k.views.toLocaleString('es-AR')} en 30 días · {delta(k.views, k.prevViews) ?? 'sin datos previos'}</p><Cols rows={daily({ days: 30 })} /></section> },
    { id: 'planes', title: 'Negocios por plan', def: 'm', node: (
      <section className="card"><h2>Negocios por plan</h2>
        <HBars rows={plans.map((p) => ({ label: p.name, n: byPlan.find((b) => b.plan === p.id)?.n ?? 0 }))} empty="Todavía no hay negocios." />
        <div className="row"><Link href="/admin/negocios" className="btn sm btn-line">Ver negocios</Link></div>
      </section>
    ) },
    { id: 'fundador', title: 'Socios fundadores', def: 's', node: <Kpi k="Socios fundadores" n={`${fs.used} / ${fs.cap}`}><span className="small muted">{fs.open ? `Quedan ${fs.left} lugares` : 'Cerrado'} · <Link href="/admin/planes">Ajustar</Link></span></Kpi> },
    { id: 'bonif', title: 'Bonificado y canjes', def: 's', node: <Kpi k="Bonificado (30 días)" n={big(bon.b)}><span className="small muted">En canje: {big(bon.c)} · <Link href="/admin/bonificaciones">Ver</Link></span></Kpi> },
    { id: 'leads', title: 'Últimas consultas', def: 'm', node: <section className="card"><h2>Últimas consultas</h2><List href="/admin/crm" empty="Todavía no hay consultas." rows={leads.map((r, i) => <li key={i}><b>{r.name}</b> → {r.biz}<span className="muted"> · {d(r.ts)}</span></li>)} /></section> },
    { id: 'nuevos', title: 'Negocios nuevos', def: 'm', node: <section className="card"><h2>Negocios nuevos</h2><List href="/admin/publicado?ver=negocios" empty="Todavía no hay negocios." rows={nuevos.map((r, i) => <li key={i}><b>{r.name}</b><span className="muted"> · {r.kind} · {d(r.created_at)}</span></li>)} /></section> },
    { id: 'tasaciones', title: 'Pedidos de tasación', def: 'm', node: <section className="card"><h2>Pedidos de tasación</h2><List href="/panel/tasaciones" empty="Todavía no hay pedidos." rows={tas.map((r, i) => <li key={i}><b>{r.name}</b> · {r.tipo} {r.m2} m² en {zn(r.zona)}<span className="muted"> · {d(r.ts)}</span></li>)} /></section> },
    { id: 'zonas', title: 'Zonas: interés contra oferta', def: 'l', node: (
      <section className="card"><h2>Zonas: interés contra oferta</h2>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Zona</th><th>Toques en el mapa y tarjetas</th><th>Propiedades reales publicadas</th><th>Interés por propiedad</th></tr></thead><tbody>
          {zoneRows.sort((a, b) => b.dem / (b.ofer || 1) - a.dem / (a.ofer || 1)).map((r) => (
            <tr key={r.z.id}><td><b>{r.z.name}</b></td><td>{r.dem}</td><td>{r.ofer}</td><td><b>{(r.dem / (r.ofer || 1)).toFixed(1).replace('.', ',')}</b></td></tr>
          ))}
        </tbody></table></div>
        <p className="small muted" style={{ margin: 0 }}>Sirve para salir a buscar inmobiliarias y vender destacados donde hay más interés que oferta.</p>
      </section>
    ) },
    { id: 'atajos', title: 'Accesos rápidos', def: 'm', node: (
      <section className="card"><h2>Accesos rápidos</h2><div className="bw-todo">
        <Link href="/admin/publicado">Todo lo publicado</Link><Link href="/admin/publicado?ver=importar">Importar a un negocio</Link>
        <Link href="/admin/banners">Banners</Link><Link href="/admin/contenido">Placas para Instagram</Link>
        <Link href="/admin/actualizar">Actualizar sitio</Link><Link href="/" target="_blank">Ver el sitio</Link>
      </div></section>
    ) },
  ];
  // Cada sección del menú también es un widget (oculto hasta que lo sumás o lo arrastrás desde el menú).
  for (const it of adminMenu()) {
    if (it.href === '/admin') continue;
    const cnt = (it as { count?: number }).count;
    widgets.push({ id: 'link:' + it.href, title: it.label, def: 's', off: true, node: (
      <Link href={it.href} className="kpi bw-link">
        <span className="k">{(it as { group?: string }).group ?? 'Sección'}</span>
        <span className="n" style={{ fontSize: 20 }}>{it.label}</span>
        <span className="small">{cnt ? <b className="bw-cnt">{cnt} pendientes</b> : 'Abrir →'}</span>
      </Link>
    ) });
  }
  const layout = getSetting<Layout>(`admin_board_${u.id}`, []);
  return (
    <>
      <div className="ap-head"><div><h1>Todo el portal de un vistazo</h1><p>Últimos 30 días. Las propiedades de ejemplo no cuentan: solo lo que cargan los negocios. Armá tu tablero con lo que quieras ver.</p></div></div>
      <AdminBoard widgets={widgets} layout={layout} />
    </>
  );
}
