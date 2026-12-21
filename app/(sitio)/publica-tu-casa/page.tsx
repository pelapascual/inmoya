import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { prices } from '@/lib/server/billing';
import { launch } from '@/lib/server/launch';

export const metadata: Metadata = {
  title: 'Publicá tu casa: vendé, alquilá o ponela como temporario',
  description: 'Dueños directos: publicá tu casa en inmoya en minutos. Venta, alquiler o temporario con calendario sincronizado con Airbnb y Booking. Pagás solo por aviso.',
  alternates: { canonical: '/publica-tu-casa' },
};

const OPCIONES = [
  { op: 'venta', emoji: '🏡', t: 'Vendé tu casa', d: 'Fotos, precio y listo. Te consultan por WhatsApp y ves cuánta gente la mira.', b: 'Quiero vender' },
  { op: 'alquiler', emoji: '🔑', t: 'Alquilala', d: 'Alquiler por mes. Mostramos el costo total con expensas y avisamos a quien la estaba buscando.', b: 'Quiero alquilar' },
  { op: 'temporario', emoji: '🌄', t: 'Ponela como temporario', d: 'Precio por noche, limpieza y calendario. Si ya está en Airbnb o Booking, se sincroniza solo.', b: 'Quiero temporario' },
];

export default async function PublicaTuCasa() {
  await connection();
  const p = prices();
  const $ = (n: number) => '$ ' + n.toLocaleString('es-AR');
  return (
    <main className="wrap ptc">
      <section className="ptc-hero">
        <span className="eyebrow">Para dueños</span>
        <h1 className="display">Publicá tu casa. <span className="mint">Ya.</span></h1>
        <p className="lead">Sin inmobiliaria de por medio: elegís qué querés hacer, cargás fotos y precio, y te escriben directo a vos.</p>
      </section>
      <section className="ptc-ops">
        {OPCIONES.map((o) => (
          <Link key={o.op} href={`/sumate?tipo=particular&op=${o.op}`} className="ptc-op" data-track="ptc_op" data-label={o.op}>
            <span className="ptc-emoji" aria-hidden="true">{o.emoji}</span>
            <strong className="display">{o.t}</strong>
            <span className="small">{o.d}</span>
            <span className="btn btn-primary">{o.b}</span>
          </Link>
        ))}
      </section>
      <section className="ptc-import">
        <div>
          <strong className="display">¿Ya la tenés publicada en otro lado?</strong>
          <p className="small">Pegá el link de Airbnb, Booking, Zonaprop, Mercado Libre, Argenprop, Inmoclick o tu Instagram y armamos el aviso solo. Vos revisás y publicás.</p>
        </div>
        <Link href="/sumate?tipo=particular&ir=importar" className="btn btn-dark" data-track="ptc_importar">Pegar un link</Link>
      </section>
      <section className="ptc-steps">
        {[['1', 'Te creás la cuenta', 'Con Google o tu mail. Un minuto.'], ['2', 'Cargás la casa', 'Fotos, precio y zona. Lo demás es opcional.'], ['3', 'Te escriben', 'Las consultas te llegan por WhatsApp y al celu.']].map(([n, t, d]) => (
          <div key={n}><b className="ptc-n">{n}</b><strong>{t}</strong><span className="small">{d}</span></div>
        ))}
      </section>
      <section className="ptc-price">
        <strong className="display">Cuánto sale</strong>
        {launch().owner_free_on && <p><b>Tu primer aviso es gratis por {launch().owner_free_days} días.</b></p>}
        <p>Aviso por 30 días: <b>{$(p.aviso)}</b>.{launch().biz_feature ? <> Con destacado 7 días: <b>{$(p.aviso_dest)}</b>.</> : null} Renovás cuando quieras. La operación la arreglás vos, directo con quien te consulta.</p>
        <p className="small">¿Sos inmobiliaria, corredor o tenés varias propiedades? <Link href="/sumate">Mirá los planes para negocios</Link>.</p>
      </section>
    </main>
  );
}
