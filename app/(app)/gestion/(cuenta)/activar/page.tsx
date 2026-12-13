import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { gestionState } from '@/lib/server/gestion';
import { gestionPrice, money, prices } from '@/lib/server/billing';
import { GPrice } from '@/components/gestion/Price';
import { ivaLabel } from '@/lib/server/payconf';
import { activateTrial, cancelGestion, saveGestionAccount, subscribeGestion } from '@/lib/server/actions/gestion';

export const metadata = { title: 'Mi cuenta' };

const OK: Record<string, string> = { datos: 'Guardamos tus datos.', baja: 'Listo, diste de baja el abono. Podés seguir usando Gestión hasta la fecha que ya pagaste.' };

export default async function Activar({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness('/gestion/alta');
  const st = gestionState(biz);
  const p = prices();
  const gp = gestionPrice();
  const iva = ivaLabel();
  const open = db().prepare("SELECT id, status FROM charges WHERE business_id = ? AND kind = 'gestion' AND status IN ('pendiente','rechazado','informado') ORDER BY id DESC LIMIT 1").get(biz.id) as { id: number; status: string } | undefined;
  const until = st.until ? new Date(st.until).toLocaleDateString('es-AR') : '';
  return (
    <>
      {sp.ok && OK[sp.ok] && <div className="okmsg" role="status">{OK[sp.ok]}</div>}
      <section className="ges-hero">
        <div>
          <span className="kick"><img src="/brand/isotipo-gestion.svg" alt="" width={26} height={26} /> inmoya Gestión</span>
          <h1>Todos tus alquileres, en orden y en un solo lugar.</h1>
          <p>Para inmobiliarias y personas que administran muchas propiedades: casas, departamentos, oficinas, locales, temporarios y alquileres mensuales.</p>
          {!st.status && (
            <form action={activateTrial} className="row">
              <button className="btn btn-gold">Probar gratis {p.gestion_trial} días</button>
              <span className="small" style={{ color: 'var(--soft)' }}>Después, <GPrice p={gp} iva={iva} />. Sin tarjeta.</span>
            </form>
          )}
          {st.status && st.active && <Link href="/gestion" className="btn btn-gold">Ir al tablero</Link>}
        </div>
        <ul>
          <li><b>Inquilinos, dueños y garantes</b><span>Con sus datos y el contrato firmado a mano.</span></li>
          <li><b>Cobros mes a mes</b><span>Quién pagó, quién debe y desde cuándo.</span></li>
          <li><b>Aumentos sin cuentas</b><span>IPC, ICL, CER, Casa Propia o porcentaje fijo: te avisamos cuándo toca.</span></li>
          <li><b>Impuestos y servicios</b><span>Municipal, rentas, agua, luz, gas y expensas con su comprobante.</span></li>
          <li><b>Mensajes por WhatsApp</b><span>Recordatorios y avisos de aumento listos para mandar.</span></li>
        </ul>
      </section>
      {st.status && (
        <section className="card">
          <h2>Mi abono</h2>
          {st.trial && <p style={{ margin: 0 }}>Estás en la <b>prueba gratis</b>: {st.active ? `te quedan ${st.daysLeft} días (hasta el ${until}).` : `terminó el ${until}.`} Para seguir, contratá el abono: <GPrice p={gp} iva={iva} />. Todo lo que cargaste queda guardado.</p>}
          {st.status === 'cortesia' && <p style={{ margin: 0 }}>Tenés inmoya Gestión <b>de regalo</b>{st.forever ? '' : ` hasta el ${until}`}. ¡Que lo disfrutes!</p>}
          {st.status === 'activa' && <p style={{ margin: 0 }}>Abono <b>activo</b>, pagado hasta el {until}. Cada mes te llega el cobro en Pagos.</p>}
          {st.status === 'baja' && <p style={{ margin: 0 }}>Diste de baja el abono. {st.active ? `Podés usarlo hasta el ${until}.` : `Terminó el ${until}.`} Lo que cargaste queda guardado por si volvés.</p>}
          <div className="row">
            {open ? (
              <Link href={`/gestion/pagos?c=${open.id}`} className="btn btn-primary">{open.status === 'informado' ? 'Ver el pago en revisión' : 'Pagar el abono'}</Link>
            ) : st.status !== 'activa' ? (
              <form action={subscribeGestion}><button className="btn btn-primary">Contratar por {money(gp.final)} al mes</button></form>
            ) : null}
            {st.status === 'activa' && <form action={cancelGestion}><button className="btn btn-line sm">Dar de baja</button></form>}
          </div>
        </section>
      )}
      {st.status && (
        <section className="card">
          <h2>Mis datos</h2>
          <p className="small muted" style={{ margin: 0 }}>{biz.kind === 'gestion' ? 'Tu cuenta de inmoya Gestión. Es independiente de inmoya Negocios: no necesitás plan ni avisos publicados.' : 'Son los mismos datos de tu cuenta de inmoya Negocios. El abono de Gestión se paga aparte de tu plan.'}</p>
          <form action={saveGestionAccount} style={{ display: 'grid', gap: 12 }}>
            <div className="f2">
              <label className="fld"><span>Nombre o administración</span><input className="inp" name="name" defaultValue={biz.name} required maxLength={80} /></label>
              <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" defaultValue={biz.whatsapp ?? ''} inputMode="tel" maxLength={20} /></label>
              <label className="fld"><span>Mail para avisos y facturas</span><input className="inp" name="email" type="email" defaultValue={biz.email ?? ''} maxLength={120} /></label>
              <label className="fld"><span>CUIT (para la factura, opcional)</span><input className="inp" name="cuit" defaultValue={biz.cuit ?? ''} maxLength={13} /></label>
            </div>
            <div><button className="btn btn-line">Guardar</button></div>
          </form>
        </section>
      )}
    </>
  );
}
