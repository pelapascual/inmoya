import { requireBusiness } from '@/lib/server/auth';
import { db, getSetting } from '@/lib/server/db';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { SUB_STATUS, subOf, subsEnabled } from '@/lib/server/mp';
import { cancelSub, subscribePlan } from '@/lib/server/actions/cobroauto';
import { ivaLabel } from '@/lib/server/payconf';

const OK: Record<string, [string, string]> = {
  'mp-sub': ['okmsg', '¡Listo! Cuando Mercado Pago confirme el débito, tu plan queda activo solo.'],
  'mp-error': ['err', 'No pudimos conectar con Mercado Pago. Probá de nuevo en un rato.'],
  mail: ['err', 'Poné el mail de tu cuenta de Mercado Pago.'],
  cancelada: ['okmsg', 'Cancelaste el débito automático. Tu plan sigue hasta la fecha que ya pagaste.'],
};

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const promo = getSetting<string>('promo', '');
  const subs = subsEnabled();
  const iva = ivaLabel();
  const sub = subOf(biz.id);
  const live = sub && ['authorized', 'pending'].includes(sub.status) ? sub : null;
  const until = (db().prepare('SELECT plan_until FROM businesses WHERE id = ?').get(biz.id) as { plan_until: number | null }).plan_until;
  const owner = (db().prepare('SELECT u.email FROM users u WHERE u.id = ?').get(biz.owner_id) as { email: string } | undefined)?.email ?? '';
  const mail = live?.email || biz.email || owner;
  return (
    <>
      <div className="ap-head"><div><h1>Plan</h1><p>Estás en el plan <b>{plans.find((p) => p.id === biz.plan)?.name ?? biz.plan}</b>{until ? `, pagado hasta el ${new Date(until).toLocaleDateString('es-AR')}` : ''}.</p></div></div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      {promo && <div className="okmsg">{promo}</div>}
      {live && (
        <section className="card" style={{ display: 'grid', gap: 8 }}>
          <h2>Débito automático con Mercado Pago</h2>
          <p style={{ margin: 0 }}>Plan <b>{plans.find((p) => p.id === live.plan)?.name ?? live.plan}</b> · $ {live.amount.toLocaleString('es-AR')} por mes · <b>{SUB_STATUS[live.status] ?? live.status}</b></p>
          <form action={cancelSub}><button className="btn btn-line sm">Cancelar débito automático</button></form>
        </section>
      )}
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {plans.map((p) => (
          <div key={p.id} className="card" style={p.id === biz.plan ? { border: '2px solid var(--green)' } : undefined}>
            <div className="row sb"><h2>{p.name}</h2>{p.id === biz.plan && <span className="pill">Tu plan</span>}</div>
            <span className="small muted">{p.blurb}</span>
            <div style={{ fontFamily: 'var(--display)', fontSize: 28, fontWeight: 700 }}>{p.price ? `$ ${p.price.toLocaleString('es-AR')}` : 'Por aviso'}<span className="small muted" style={{ fontWeight: 400 }}>{p.price ? ` /mes${iva}` : ''}</span></div>
            <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            {subs && p.price > 0 && !(live?.plan === p.id) ? (
              <form action={subscribePlan} style={{ display: 'grid', gap: 6 }}>
                <input type="hidden" name="plan" value={p.id} />
                <label className="fld"><span className="small">Mail de tu cuenta de Mercado Pago</span><input className="inp" name="email" type="email" defaultValue={mail} required /></label>
                <button className="btn btn-primary">{p.id === biz.plan ? 'Pagar con débito automático' : `Pasarme a ${p.name} con débito automático`}</button>
              </form>
            ) : p.id !== biz.plan && !(live?.plan === p.id) ? (
              <a className="btn btn-line" href={`mailto:hola@inmoya.com.ar?subject=${encodeURIComponent('Quiero el plan ' + p.name)}&body=${encodeURIComponent('Negocio: ' + biz.name)}`}>Pedir el plan {p.name}</a>
            ) : null}
          </div>
        ))}
      </div>
      <p className="small muted">{subs ? 'Con el débito automático, Mercado Pago te cobra cada mes y el plan se renueva solo. Lo cancelás cuando quieras desde acá.' : 'Los cambios de plan los activa el equipo de inmoya.'}</p>
    </>
  );
}
