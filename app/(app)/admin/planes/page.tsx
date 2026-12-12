import { getSetting } from '@/lib/server/db';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { PlansForm } from '@/components/app/AdminForms';

export default async function Planes() {
  return (
    <>
      <div className="ap-head"><div><h1>Planes y precios</h1><p>Precios mensuales en pesos más IVA. Ajustalos por inflación cuando haga falta.</p></div></div>
      <PlansForm plans={getSetting<Plan[]>('plans', DEFAULT_PLANS)} promo={getSetting('promo', '')} cap={getSetting('unverified_cap', 5)} />
    </>
  );
}
