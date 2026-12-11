import Link from 'next/link';
import { db, getSetting } from '@/lib/server/db';
import { daily, kpis, siteTotals } from '@/lib/server/stats';
import { Cols, HBars, Kpi, delta } from '@/components/app/Charts';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { ZONES } from '@/lib/data';

export default async function AdminHome() {
  const n = (sql: string, ...a: (string | number)[]) => (db().prepare(sql).get(...a) as { n: number }).n;
  const since30 = Date.now() - 30 * 864e5;
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const byPlan = db().prepare("SELECT plan, COUNT(*) n FROM businesses WHERE status = 'activo' GROUP BY plan").all() as { plan: string; n: number }[];
  const mrr = byPlan.reduce((a, r) => a + (plans.find((p) => p.id === r.plan)?.price ?? 0) * r.n, 0);
  const k = kpis({ days: 30 });
  const site = siteTotals(30);
  const zoneRows = ZONES.map((z) => {
    const ofer = n("SELECT COUNT(*) n FROM listings WHERE zona = ? AND status = 'activa'", z.id);
    const dem = n("SELECT COUNT(*) n FROM events WHERE type IN ('stage_zone','zone_card') AND name = ? AND ts >= ?", z.id, since30);
    return { z, ofer, dem };
  });
  return (
    <>
      <div className="ap-head"><div><h1>Todo el portal de un vistazo</h1><p>Últimos 30 días. Las propiedades de ejemplo no cuentan: solo lo que cargan los negocios.</p></div></div>
      <div className="kpis">
        <Kpi k="Negocios activos" n={n("SELECT COUNT(*) n FROM businesses WHERE status = 'activo'")} d={`+${n('SELECT COUNT(*) n FROM businesses WHERE created_at >= ?', since30)} este mes`} />
        <Kpi k="Propiedades publicadas" n={n("SELECT COUNT(*) n FROM listings WHERE status = 'activa'")}>
          <span className="small muted">{n("SELECT COUNT(*) n FROM listings WHERE status = 'activa' AND op = 'venta'")} venta · {n("SELECT COUNT(*) n FROM listings WHERE status = 'activa' AND op = 'alquiler'")} alquiler</span>
        </Kpi>
        <Kpi k="Consultas a negocios" n={n('SELECT COUNT(*) n FROM leads WHERE ts >= ?', since30)} />
        <Kpi k="Personas en el sitio" n={site.people} />
        <Kpi k="Ingreso mensual de lista" n={'$ ' + (mrr >= 1e6 ? (mrr / 1e6).toFixed(1).replace('.', ',') + ' M' : mrr.toLocaleString('es-AR'))}><span className="small muted">Antes de promociones</span></Kpi>
      </div>
      <div className="two">
        <section className="card"><h2>Visitas a fichas por día</h2><p className="small muted" style={{ margin: 0 }}>{k.views.toLocaleString('es-AR')} en 30 días · {delta(k.views, k.prevViews) ?? 'sin datos previos'}</p><Cols rows={daily({ days: 30 })} /></section>
        <section className="card">
          <h2>Negocios por plan</h2>
          <HBars rows={plans.map((p) => ({ label: p.name, n: byPlan.find((b) => b.plan === p.id)?.n ?? 0 }))} empty="Todavía no hay negocios." />
          <div className="row">
            <Link href="/admin/moderacion" className="btn sm btn-line">Moderación ({n("SELECT COUNT(*) n FROM listings WHERE status = 'revision'")})</Link>
            <Link href="/admin/negocios" className="btn sm btn-line">Ver negocios</Link>
          </div>
        </section>
      </div>
      <section className="card">
        <h2>Zonas: interés contra oferta</h2>
        <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Zona</th><th>Toques en el mapa y tarjetas</th><th>Propiedades reales publicadas</th><th>Interés por propiedad</th></tr></thead><tbody>
          {zoneRows.sort((a, b) => b.dem / (b.ofer || 1) - a.dem / (a.ofer || 1)).map((r) => (
            <tr key={r.z.id}><td><b>{r.z.name}</b></td><td>{r.dem}</td><td>{r.ofer}</td><td><b>{(r.dem / (r.ofer || 1)).toFixed(1).replace('.', ',')}</b></td></tr>
          ))}
        </tbody></table></div>
        <p className="small muted" style={{ margin: 0 }}>Sirve para salir a buscar inmobiliarias y vender destacados donde hay más interés que oferta.</p>
      </section>
    </>
  );
}
