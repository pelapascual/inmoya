import { requireBusiness } from '@/lib/server/auth';
import { getSetting } from '@/lib/server/db';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';

export default async function PlanPage() {
  const { biz } = await requireBusiness();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS);
  const promo = getSetting<string>('promo', 'Lanzamiento: el plan Pro es gratis el primer año para las inmobiliarias que se sumen.');
  return (
    <>
      <div className="ap-head"><div><h1>Plan</h1><p>Estás en el plan <b>{plans.find((p) => p.id === biz.plan)?.name ?? biz.plan}</b>.</p></div></div>
      {promo && <div className="okmsg">{promo}</div>}
      <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {plans.map((p) => (
          <div key={p.id} className="card" style={p.id === biz.plan ? { border: '2px solid var(--green)' } : undefined}>
            <div className="row sb"><h2>{p.name}</h2>{p.id === biz.plan && <span className="pill">Tu plan</span>}</div>
            <span className="small muted">{p.blurb}</span>
            <div style={{ fontFamily: 'var(--display)', fontSize: 28, fontWeight: 700 }}>{p.price ? `$ ${p.price.toLocaleString('es-AR')}` : 'Gratis'}<span className="small muted" style={{ fontWeight: 400 }}>{p.price ? ' /mes + IVA' : ''}</span></div>
            <ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
            {p.id !== biz.plan && (
              <a className="btn btn-line" href={`mailto:hola@inmoya.com.ar?subject=${encodeURIComponent('Quiero el plan ' + p.name)}&body=${encodeURIComponent('Negocio: ' + biz.name)}`}>Pedir el plan {p.name}</a>
            )}
          </div>
        ))}
      </div>
      <p className="small muted">Los cambios de plan los activa el equipo de inmoya. El cobro automático con Mercado Pago llega en una próxima versión.</p>
    </>
  );
}
