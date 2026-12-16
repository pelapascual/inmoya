import Link from 'next/link';

// Cierre de la portada: tres tarjetas cortas para quien no viene a buscar casa.
// Lo largo (servicios con simulador de crédito, planes para inmobiliarias) vive en su propia página.
export function OwnerCards({ servicios, inmos }: { servicios: boolean; inmos: boolean }) {
  const cards = [
    {
      key: 'duenos',
      tone: 'green',
      title: '¿Querés vender o alquilar tu propiedad?',
      text: 'Publicala como dueño directo y las consultas te llegan a vos. Pagás solo por aviso.',
      cta: 'Publicar mi propiedad',
      href: '/sumate?tipo=particular',
    },
    {
      key: 'temporario',
      tone: 'sun',
      title: '¿Tenés un temporario?',
      text: 'Alquilalo por noche o por semana: precio por noche, mínimo de noches y calendario sincronizado con Airbnb o Booking.',
      cta: 'Poner en alquiler temporario',
      href: '/sumate?tipo=particular&op=temporario',
    },
    inmos && {
      key: 'inmos',
      tone: 'malbec',
      title: '¿Sos inmobiliaria?',
      text: 'Todas tus propiedades desde $ 3.000 por aviso. Mirá los planes y sumate en un minuto.',
      cta: 'Ver planes',
      href: '/para-inmobiliarias',
    },
    servicios && {
      key: 'servicios',
      tone: 'blue',
      title: 'Después de encontrar casa',
      text: 'Crédito, garantía, mudanza, escribanía y un simulador para saber cuánto pagarías por mes.',
      cta: 'Ver servicios',
      href: '/servicios',
    },
  ].filter((c) => !!c);
  return (
    <section className="section reveal owner-cards" aria-label="Para dueños, inmobiliarias y servicios">
      {cards.map((c) => (
        <Link key={c.key} href={c.href} className={`oc oc-${c.tone}`} data-track="home_card" data-label={c.key}>
          <strong>{c.title}</strong>
          <span>{c.text}</span>
          <b>{c.cta} →</b>
        </Link>
      ))}
    </section>
  );
}
