import Link from 'next/link';
import { db, getSetting } from '@/lib/server/db';
import { ivaLabel } from '@/lib/server/payconf';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { PlansForm } from '@/components/app/AdminForms';
import { founderOf, founderSlots, launch } from '@/lib/server/launch';
import { removeFounder, saveLaunchForm } from '@/lib/server/actions/launch';

const OK: Record<string, string> = { lanzamiento: 'Precios de lanzamiento guardados.', quitado: 'Le sacamos el beneficio de socio fundador (el plan queda como está).' };

export default async function Planes({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const l = launch();
  const s = founderSlots();
  const founders = (db().prepare("SELECT id, name, plan, settings FROM businesses WHERE settings LIKE '%\"founder\":{%' ORDER BY name").all() as { id: number; name: string; plan: string; settings: string }[]);
  return (
    <>
      <div className="ap-head"><div><h1>Planes y precios</h1><p>Precios mensuales en pesos{ivaLabel() ? ' más IVA' : ' (sin IVA aparte: facturás como monotributista)'}. Ajustalos por inflación cuando haga falta.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className="okmsg" role="status">{OK[sp.ok]}</div>}
      <form action={saveLaunchForm} className="card" style={{ display: 'grid', gap: 12 }}>
        <h2>Precios de lanzamiento</h2>
        <p className="small muted" style={{ margin: 0 }}>Para llenar el sitio antes de cobrar. Se ven en el panel de cada negocio y en la página para inmobiliarias.</p>
        <label className="row"><input type="checkbox" name="founder_on" defaultChecked={l.founder_on} /> <span><b>Socio fundador</b> · usados {s.used} de {s.cap} cupos</span></label>
        <div className="f2">
          <label className="fld"><span>Cupos</span><input className="inp" name="founder_cap" type="number" min={0} defaultValue={l.founder_cap} /></label>
          <label className="fld"><span>Plan que reciben</span><select className="inp" name="founder_plan" defaultValue={l.founder_plan}>{plans.filter((p) => p.price).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label className="fld"><span>Gratis hasta</span><input className="inp" name="founder_until" type="date" defaultValue={l.founder_until} /></label>
          <label className="fld"><span>Después, % de descuento</span><input className="inp" name="founder_pct" type="number" min={0} max={100} defaultValue={l.founder_pct} /></label>
          <label className="fld"><span>Meses con el descuento (precio congelado)</span><input className="inp" name="founder_months" type="number" min={0} max={60} defaultValue={l.founder_months} /></label>
        </div>
        <label className="row"><input type="checkbox" name="free_on" defaultChecked={l.free_on} /> <span><b>Plan gratis</b> para inmobiliarias sin plan, hasta</span> <input className="inp" name="free_limit" type="number" min={0} max={100} defaultValue={l.free_limit} style={{ width: 80 }} /> <span>avisos publicados</span></label>
        <label className="row"><input type="checkbox" name="owner_free_on" defaultChecked={l.owner_free_on} /> <span><b>Primer aviso gratis</b> para dueños directos, por</span> <input className="inp" name="owner_free_days" type="number" min={1} max={365} defaultValue={l.owner_free_days} style={{ width: 80 }} /> <span>días</span></label>
        <div><button className="btn btn-primary">Guardar</button></div>
        {founders.length > 0 && (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Socio fundador</th><th>Plan</th><th>Gratis hasta</th><th>Después</th><th /></tr></thead>
            <tbody>{founders.map((b) => { const f = founderOf(b.settings)!; return (
              <tr key={b.id}><td>{b.name}</td><td>{plans.find((p) => p.id === b.plan)?.name ?? b.plan}</td><td>{new Date(f.free_until).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}</td><td>{f.pct}% off por {f.months} meses</td>
                <td><button className="btn sm btn-line" form={`quitar-${b.id}`}>Quitar beneficio</button></td></tr>
            ); })}</tbody>
          </table></div>
        )}
      </form>
      {founders.map((b) => <form key={b.id} id={`quitar-${b.id}`} action={removeFounder}><input type="hidden" name="id" value={b.id} /></form>)}
      <section className="card row sb" style={{ gap: 12 }}>
        <div><h2 style={{ margin: 0 }}>Regalar o bonificar</h2><p className="small muted" style={{ margin: 0 }}>Darle a alguien un plan o inmoya Gestión gratis, o con un % de descuento, hasta una fecha o sin vencimiento.</p></div>
        <div className="row"><Link className="btn btn-line" href="/admin/bonificaciones">Plan bonificado</Link><Link className="btn btn-primary" href="/admin/bonificaciones#gestion">inmoya Gestión de regalo</Link></div>
      </section>
      <PlansForm plans={plans} promo={getSetting('promo', '')} cap={getSetting('unverified_cap', 5)} />
    </>
  );
}
