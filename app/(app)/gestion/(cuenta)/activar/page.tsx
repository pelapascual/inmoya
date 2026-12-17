import Link from 'next/link';
import { requireBusiness } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { gestionState } from '@/lib/server/gestion';
import { gestionBonusOf, gestionPriceFor, money, prices } from '@/lib/server/billing';
import { GPrice } from '@/components/gestion/Price';
import { ivaLabel } from '@/lib/server/payconf';
import { activateTrial, cancelGestion, saveGestionAccount, saveGestionCobro, saveGestionLogo, subscribeGestion } from '@/lib/server/actions/gestion';
import { gconf } from '@/lib/server/portal';
import { FilePick } from '@/components/gestion/FilePick';

export const metadata = { title: 'Mi cuenta' };

const OK: Record<string, string> = {
  logo: 'Listo, actualizamos tu logo.', 'logo-mal': 'No pudimos leer esa imagen. Probá con un JPG o PNG.', cobro: 'Guardamos cómo te pagan los inquilinos.', 'mp-mal': 'Mercado Pago no aceptó esa credencial. Revisá que sea el Access Token de producción.',
  datos: 'Guardamos tus datos.', baja: 'Listo, diste de baja el abono. Podés seguir usando Gestión hasta la fecha que ya pagaste.' };

export default async function Activar({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireBusiness('/gestion/alta');
  const st = gestionState(biz);
  const p = prices();
  const gp = gestionPriceFor(biz.settings);
  const gb = gestionBonusOf(biz.settings);
  const iva = ivaLabel();
  const open = db().prepare("SELECT id, status FROM charges WHERE business_id = ? AND kind = 'gestion' AND status IN ('pendiente','rechazado','informado') ORDER BY id DESC LIMIT 1").get(biz.id) as { id: number; status: string } | undefined;
  const conf = gconf(biz);
  const until = st.until ? new Date(st.until).toLocaleDateString('es-AR') : '';
  return (
    <>
      {sp.ok && OK[sp.ok] && <div className={sp.ok.endsWith('-mal') ? 'err' : 'okmsg'} role="status">{OK[sp.ok]}</div>}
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
          <li><b>Gastos e impuestos</b><span>Impuestos, servicios, expensas y reparaciones con su comprobante. El inquilino también los carga y vos los aprobás.</span></li>
          <li><b>Mensajes por WhatsApp</b><span>Recordatorios y avisos de aumento listos para mandar.</span></li>
        </ul>
      </section>
      {st.status && (
        <section className="card">
          <h2>Mi abono</h2>
          {st.trial && <p style={{ margin: 0 }}>Estás en la <b>prueba gratis</b>: {st.active ? `te quedan ${st.daysLeft} días (hasta el ${until}).` : `terminó el ${until}.`} Para seguir, contratá el abono: <GPrice p={gp} iva={iva} />. Todo lo que cargaste queda guardado.</p>}
          {st.status === 'cortesia' && <p style={{ margin: 0 }}>Tenés inmoya Gestión <b>de regalo</b>{st.forever ? '' : ` hasta el ${until}`}. ¡Que lo disfrutes!</p>}
          {st.status === 'activa' && <p style={{ margin: 0 }}>Abono <b>activo</b>, pagado hasta el {until}. Cada mes te llega el cobro en Pagos.</p>}
          {gb && gb.pct < 100 && <p style={{ margin: 0 }}>Tenés una <b>bonificación del {gb.pct}%</b> en el abono{gb.until ? ` hasta el ${new Date(gb.until).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}` : ''}: pagás {money(gp.final)} por mes.</p>}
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
      {st.status && (
        <section className="card" id="marca">
          <h2>Tu marca en la app del inquilino</h2>
          <p className="small muted" style={{ margin: 0 }}>Cada inquilino recibe un link privado para cargar sus datos y los del garante, ver sus cuotas, bajar los recibos y pagar. Se instala en el celu como <b>inmoya Gestión · {biz.name}</b>, con tu logo.</p>
          <div className="row" style={{ alignItems: 'center' }}>
            {biz.logo ? <img src={biz.logo} alt="Tu logo" style={{ height: 56, maxWidth: 160, objectFit: 'contain', background: '#fff', borderRadius: 10, padding: 6, border: '1px solid var(--line, #eee)' }} /> : <span className="small muted">Todavía no subiste tu logo.</span>}
            <form action={saveGestionLogo} className="ginline"><FilePick name="logo" label="Elegir imagen" accept="image/*" required /><button className="btn btn-line sm">{biz.logo ? 'Cambiar logo' : 'Subir logo'}</button></form>
            {biz.logo && <form action={saveGestionLogo}><input type="hidden" name="quitar" value="1" /><button className="btn btn-line sm">Quitar</button></form>}
          </div>
        </section>
      )}
      {st.status && (
        <section className="card" id="cobro">
          <h2>Cómo te pagan los inquilinos</h2>
          <form action={saveGestionCobro} style={{ display: 'grid', gap: 12 }}>
            <div className="f2">
              <label className="fld"><span>Alias</span><input className="inp" name="alias" defaultValue={conf.alias ?? ''} maxLength={60} /></label>
              <label className="fld"><span>CBU o CVU</span><input className="inp" name="cbu" defaultValue={conf.cbu ?? ''} inputMode="numeric" maxLength={30} /></label>
              <label className="fld"><span>Titular de la cuenta</span><input className="inp" name="titular" defaultValue={conf.titular ?? ''} maxLength={100} /></label>
              <label className="fld"><span>Banco o billetera</span><input className="inp" name="banco" defaultValue={conf.banco ?? ''} maxLength={60} /></label>
            </div>
            <details className="gmore" open={!!conf.mp_token}>
              <summary>Cobrar con Mercado Pago {conf.mp_on && conf.mp_token ? '(activo)' : ''}</summary>
              <div style={{ display: 'grid', gap: 10, marginTop: 10 }}>
                <p className="small muted" style={{ margin: 0 }}>El inquilino paga con tarjeta, dinero en cuenta o efectivo y la plata entra directo en <b>tu</b> cuenta de Mercado Pago. La cuota queda cobrada sola y le sale el recibo. Pegá el <b>Access Token de producción</b> de tu cuenta (Mercado Pago → Tu negocio → Configuración → Credenciales).</p>
                <label className="fld"><span>Access Token</span><input className="inp" name="mp_token" type="password" autoComplete="off" placeholder={conf.mp_token ? `Cargado (termina en ${conf.mp_token.slice(-4)})` : 'APP_USR-...'} maxLength={200} /></label>
                <label className="row" style={{ alignItems: 'center', gap: 8 }}><input type="checkbox" name="mp_on" defaultChecked={!!conf.mp_on} /> Mostrar el botón &quot;Pagar con Mercado Pago&quot; a mis inquilinos</label>
                {conf.mp_token && <label className="row small" style={{ alignItems: 'center', gap: 8 }}><input type="checkbox" name="mp_quitar" /> Borrar la credencial</label>}
              </div>
            </details>
            <div><button className="btn btn-line">Guardar</button></div>
          </form>
        </section>
      )}
    </>
  );
}
