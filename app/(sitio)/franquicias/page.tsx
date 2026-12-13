import type { Metadata } from 'next';
import { franquiciaInteres } from '@/lib/server/actions/franquicias';

export const metadata: Metadata = {
  title: 'Franquiciá InmoYa en tu zona',
  description: 'Llevá InmoYa a tu ciudad o provincia: el portal, la marca y el sistema ya están hechos. Dejanos tus datos y te contamos las condiciones.',
  alternates: { canonical: '/franquicias' },
};

const BENEFICIOS = [
  { t: 'El sistema ya está hecho', d: 'Portal, buscador, Moya, paneles para inmobiliarias, cobros, banners y estadísticas. Vos te enfocás en tu zona.' },
  { t: 'Una marca que se mueve', d: 'Las mismas campañas, temporadas y novedades en todas las regiones. Lo que funciona en una zona, llega a todas.' },
  { t: 'Tu zona, tus negocios', d: 'Sumás inmobiliarias, dueños, servicios y comercios de tu región, y los acompañás de cerca.' },
  { t: 'Te acompañamos', d: 'Capacitación, materiales y soporte para arrancar y crecer.' },
];

export default async function Franquicias({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="wrap franq">
      <section className="franq-hero">
        <p className="eyebrow">Franquicias</p>
        <h1 className="display">Llevá InmoYa a tu zona.</h1>
        <p className="lead">Buscamos socios en cada ciudad y provincia para sumar inmobiliarias, dueños y servicios. Dejanos tus datos y te contamos las condiciones.</p>
        <a href="#quiero" className="btn btn-primary">Quiero saber más</a>
      </section>

      <section className="franq-grid" aria-label="Por qué InmoYa">
        {BENEFICIOS.map((b) => (
          <div key={b.t} className="card"><strong>{b.t}</strong><p className="small" style={{ margin: '6px 0 0' }}>{b.d}</p></div>
        ))}
      </section>

      <section id="quiero" className="card franq-form">
        <h2 className="h2" style={{ marginTop: 0 }}>Quiero InmoYa en mi zona</h2>
        {sp.ok ? (
          <div className="okmsg" role="status">¡Gracias! Recibimos tus datos. Te escribimos en estos días para contarte las condiciones.</div>
        ) : (
          <form action={franquiciaInteres} className="stack">
            {sp.error && <div className="err" role="alert">Completá tu nombre, la zona y un WhatsApp o mail, y tildá la casilla.</div>}
            <div className="halves">
              <label className="fld"><span>Nombre y apellido</span><input className="inp" name="nombre" required maxLength={80} autoComplete="name" /></label>
              <label className="fld"><span>Zona, ciudad o provincia</span><input className="inp" name="zona" required maxLength={120} placeholder="Ej: Neuquén capital" /></label>
            </div>
            <div className="halves">
              <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" inputMode="tel" maxLength={40} autoComplete="tel" /></label>
              <label className="fld"><span>Mail</span><input className="inp" name="email" type="email" maxLength={120} autoComplete="email" /></label>
            </div>
            <label className="fld"><span>Contanos algo (opcional)</span><textarea className="inp" name="mensaje" rows={3} maxLength={800} placeholder="A qué te dedicás, si conocés el rubro inmobiliario..." /></label>
            <input type="text" name="web" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999 }} />
            <label className="row small" style={{ gap: 8, alignItems: 'flex-start' }}><input type="checkbox" name="ok" value="1" required /> Acepto que InmoYa me contacte por WhatsApp o mail por este tema.</label>
            <button className="btn btn-primary">Enviar</button>
          </form>
        )}
      </section>
    </main>
  );
}
