import Link from 'next/link';
import { redirect } from 'next/navigation';
import { businessOf, currentUser } from '@/lib/server/auth';
import { gestionState } from '@/lib/server/gestion';
import { gestionPrice, prices } from '@/lib/server/billing';
import { ivaLabel } from '@/lib/server/payconf';
import { AltaForm } from '@/components/gestion/AltaForm';

export const metadata = { title: 'Probá inmoya Gestión', description: 'Administrá tus alquileres: inquilinos, contratos, cobros, aumentos, impuestos y mensajes por WhatsApp.' };

export default async function Alta() {
  const u = await currentUser();
  const b = u ? businessOf(u.id) : null;
  if (b) redirect(gestionState(b).status ? '/gestion' : '/gestion/activar');
  const p = prices();
  return (
    <main className="auth">
      <aside className="art-side ges-side">
        <Link href="/" className="logo brand-logo" aria-label="inmoya, inicio"><span>inmo<b>ya</b></span><span className="ges-tag">Gestión</span></Link>
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2>Todos tus alquileres, en orden y en un solo lugar.</h2>
          <p>Para inmobiliarias y personas que administran casas, departamentos, oficinas, locales y temporarios.</p>
          <ul className="ges-list">
            <li>Inquilinos, dueños, garantes y el contrato firmado</li>
            <li>Quién pagó y quién debe, mes a mes</li>
            <li>Aumentos por IPC, ICL, CER, Casa Propia o % fijo</li>
            <li>Gastos, impuestos y reparaciones con su comprobante</li>
            <li>Recordatorios por WhatsApp en un toque</li>
          </ul>
        </div>
        <img className="ges-big" src="/brand/isotipo-gestion.svg" alt="" width={300} height={300} />
      </aside>
      <div className="form-side">
        <AltaForm loggedEmail={u?.email ?? null} trialDays={p.gestion_trial} price={gestionPrice()} iva={ivaLabel()} />
      </div>
    </main>
  );
}
