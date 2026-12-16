import Link from 'next/link';
import { money } from '@/lib/gestion';

/** Tarjeta de inmoya Gestión para la parte de inmobiliarias del sitio. */
export function GestionPromo({ price, iva, trial }: { price: { list: number; off: number; final: number }; iva: string; trial: number }) {
  return (
    <section className="section ges-promo" aria-label="inmoya Gestión">
      <div className="ges-promo-txt">
        <p className="ges-promo-kick"><img src="/icons/ges-192.png" alt="" width={36} height={36} /> inmoya Gestión</p>
        <h2>¿Administrás alquileres? Llevalos en orden.</h2>
        <p>Inquilinos, contratos, cobros mes a mes, aumentos por IPC o ICL, impuestos y recordatorios por WhatsApp. Para casas, departamentos, oficinas, locales y temporarios. Se contrata aparte, con o sin plan de avisos.</p>
        <ul>
          <li>Quién pagó y quién debe, de un vistazo</li>
          <li>Te avisa cuándo toca cada aumento y te hace la cuenta</li>
          <li>Gastos, impuestos y reparaciones con su comprobante</li>
          <li>Si alquilás un aviso de inmoya, pasa a Gestión en un toque</li>
        </ul>
      </div>
      <div className="ges-promo-box">
        {price.off > 0 && <span className="ges-promo-off">{price.off}% off de lanzamiento</span>}
        {price.off > 0 && <s>{money(price.list)}</s>}
        <b>{money(price.final)}</b>
        <span>por mes{iva}</span>
        <Link href="/gestion/alta" className="btn btn-primary" data-track="gestion_probar">Probar gratis {trial} días</Link>
        <small>Sin tarjeta. Cancelás cuando quieras.</small>
      </div>
    </section>
  );
}

/** Oferta de Gestión adentro del panel de Negocios: se contrata (o se prueba) ahí mismo, y se puede cerrar. */
export function PanelGestionOffer({ price, iva, trial, canTrial, onTrial, onBuy, onHide }: {
  price: { list: number; off: number; final: number }; iva: string; trial: number; canTrial: boolean;
  onTrial: () => Promise<void>; onBuy: () => Promise<void>; onHide: () => Promise<void>;
}) {
  return (
    <section className="ges-promo ges-promo-panel" aria-label="inmoya Gestión">
      <form action={onHide} className="ges-promo-x"><button type="submit" aria-label="No me interesa, cerrar" title="Cerrar">×</button></form>
      <div className="ges-promo-txt">
        <p className="ges-promo-kick"><img src="/icons/ges-192.png" alt="" width={32} height={32} /> Nuevo · inmoya Gestión</p>
        <h2>¿También administrás alquileres?</h2>
        <p>Inquilinos, contratos, cobros, aumentos por IPC o ICL, impuestos y avisos por WhatsApp, todo en un lugar. Cuando alquilás un aviso de acá, pasa a Gestión con un toque. Se contrata aparte de tu plan.</p>
        <Link href="/gestion/activar" className="ges-promo-more">Ver qué incluye →</Link>
      </div>
      <div className="ges-promo-box">
        {price.off > 0 && <span className="ges-promo-off">{price.off}% off de lanzamiento</span>}
        {price.off > 0 && <s>{money(price.list)}</s>}
        <b>{money(price.final)}</b>
        <span>por mes{iva}</span>
        {canTrial ? (
          <>
            <form action={onTrial}><button type="submit" className="btn btn-primary" data-track="gestion_probar_panel">Probar gratis {trial} días</button></form>
            <form action={onBuy}><button type="submit" className="btn-link-ink">o contratar ya</button></form>
          </>
        ) : (
          <form action={onBuy}><button type="submit" className="btn btn-primary" data-track="gestion_contratar_panel">Contratar Gestión</button></form>
        )}
        <small>{canTrial ? 'Sin tarjeta. ' : ''}Cancelás cuando quieras.</small>
      </div>
    </section>
  );
}
