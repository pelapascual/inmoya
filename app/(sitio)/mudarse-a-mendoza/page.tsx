// Guía para quien busca casa en Mendoza desde otra provincia o desde el exterior.
// Es la página que más chances tiene de que otros sitios la enlacen y de salir en búsquedas como
// "mudarse a Mendoza", "vivir en Mendoza" o "comprar casa en Mendoza desde Buenos Aires".
import type { Metadata } from 'next';
import Link from 'next/link';
import { ZONES, fmtC } from '@/lib/data';
import { tipoDef } from '@/lib/tipos';
import type { Prop } from '@/lib/types';
import { OG_LOGO, ZONE_SEO, breadcrumbLd, faqLd, landingPath, ldJson } from '@/lib/seo';
import { publicProps } from '@/lib/server/listings';
import { zoneText } from '@/components/seo/LandingPage';

export const revalidate = 3600;

const TITLE = 'Mudarse a Mendoza: guía para elegir zona, comprar o alquilar desde lejos';
const DESC = 'Zonas de Gran Mendoza con precios del m² actualizados, cómo comprar o alquilar desde otra provincia o desde el exterior, y qué tener en cuenta antes de firmar.';

export const metadata: Metadata = {
  title: { absolute: `${TITLE} · inmoya` },
  description: DESC,
  alternates: { canonical: '/mudarse-a-mendoza' },
  openGraph: { title: TITLE, description: DESC, url: '/mudarse-a-mendoza', type: 'article', siteName: 'inmoya', locale: 'es_AR', images: [OG_LOGO] },
};

const FAQ = [
  { q: '¿En qué moneda se compra y se alquila en Mendoza?', a: 'Las propiedades en venta se publican y se pagan en dólares. Los alquileres tradicionales se publican en pesos, por mes. Los alquileres temporarios suelen tener precio por noche.' },
  { q: '¿Puedo comprar una casa en Mendoza sin viajar?', a: 'Sí. Podés ver la propiedad por videollamada, pedirle a alguien de confianza que la visite y firmar la escritura con un poder otorgado ante un escribano de tu ciudad o, si vivís afuera, ante el consulado argentino. Igual, si podés, conviene venir a ver las finalistas.' },
  { q: '¿Un extranjero puede comprar una propiedad en Mendoza?', a: 'Sí. Va a necesitar una clave fiscal argentina (CDI o CUIT) y su pasaporte. El escribano que hace la escritura te dice exactamente qué papeles hacen falta.' },
  { q: '¿Qué zona de Mendoza conviene para vivir?', a: 'Depende de lo que buscás. Ciudad de Mendoza si querés hacer todo a pie y vivir en departamento; Godoy Cruz y Guaymallén por precio y cercanía al centro; Chacras de Coria y Luján de Cuyo si buscás casa con verde y tranquilidad; Maipú si querés terreno grande entre viñedos; Las Heras y El Challao por las vistas al cerro.' },
  { q: '¿Conviene alquilar antes de comprar?', a: 'Si no conocés Mendoza, sí: un alquiler temporario de uno o dos meses te deja recorrer los barrios a distintas horas antes de decidir dónde comprar o firmar un alquiler largo.' },
  { q: '¿Cuánto cuesta buscar en inmoya?', a: 'Nada. Buscar, guardar favoritos y crear alertas es gratis. inmoya junta las propiedades de todas las inmobiliarias de Gran Mendoza en un solo lugar y muestra cada propiedad una sola vez.' },
];

type Stat = { n: number; m2: number; desde: number };
const stats = (all: Prop[], zona: string): Stat => {
  const list = all.filter((p) => p.zona === zona && p.op === 'venta');
  const m2s = list.filter((p) => p.m2 > 1 && tipoDef(p.tipo).group === 'vivienda').map((p) => p.price / p.m2);
  return { n: list.length, m2: m2s.length ? m2s.reduce((a, b) => a + b, 0) / m2s.length : 0, desde: list.length ? Math.min(...list.map((p) => p.price)) : 0 };
};

export default function MudarseAMendoza() {
  let all: Prop[] = [];
  try {
    all = publicProps();
  } catch {}
  const crumbs = [{ name: 'Inicio', path: '/' }, { name: 'Mudarse a Mendoza', path: '/mudarse-a-mendoza' }];
  return (
    <main className="wrap" style={{ paddingTop: 20, paddingBottom: 48, maxWidth: 980 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([breadcrumbLd(crumbs), faqLd(FAQ)]) }} />
      <nav aria-label="Migas" className="small" style={{ marginBottom: 12 }}>
        <Link href="/">Inicio</Link> › <span aria-current="page">Mudarse a Mendoza</span>
      </nav>

      <header className="panel" style={{ padding: 24, borderRadius: 24 }}>
        <p className="eyebrow" style={{ margin: 0 }}>Guía · Gran Mendoza</p>
        <h1 className="display" style={{ margin: '6px 0 10px', fontSize: 'clamp(26px, 4vw, 42px)', lineHeight: 1.1 }}>Mudarse a Mendoza</h1>
        <p style={{ margin: 0, maxWidth: 760 }}>
          Si estás pensando en venirte a Mendoza desde otra provincia o desde el exterior, acá tenés lo básico: cómo es cada zona, cuánto sale el m² hoy según los avisos de inmoya, y los pasos para comprar o alquilar sin vivir acá todavía.
        </p>
      </header>

      <section className="section" aria-labelledby="zonas">
        <h2 id="zonas" className="h2">Las zonas de Gran Mendoza</h2>
        <p className="muted" style={{ maxWidth: 760, marginTop: 0 }}>Gran Mendoza es la ciudad y los departamentos pegados a ella. Los precios salen de los avisos publicados hoy en inmoya y se actualizan solos.</p>
        <div style={{ display: 'grid', gap: 14 }}>
          {ZONES.map((z) => {
            const s = stats(all, z.id);
            return (
              <article key={z.id} className="panel" style={{ padding: 18, borderRadius: 18 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 19 }}>{ZONE_SEO[z.id].name}</h3>
                <p style={{ margin: '0 0 8px' }}>{zoneText(z.id)}</p>
                {s.n > 0 && (
                  <p className="small" style={{ margin: '0 0 8px' }}>
                    {s.n} {s.n === 1 ? 'propiedad' : 'propiedades'} en venta, desde {fmtC(s.desde, 'USD')}
                    {s.m2 > 0 && <> · m² promedio {fmtC(s.m2, 'USD')}</>}
                  </p>
                )}
                <div className="chips" style={{ flexWrap: 'wrap' }}>
                  <Link className="chip" href={landingPath({ op: 'venta', tipo: 'Casa', zona: z.id })}>Casas en venta</Link>
                  <Link className="chip" href={landingPath({ op: 'venta', tipo: 'Depto', zona: z.id })}>Departamentos en venta</Link>
                  <Link className="chip" href={landingPath({ op: 'alquiler', zona: z.id })}>Alquileres</Link>
                  <Link className="chip" href={landingPath({ op: 'temporario', zona: z.id })}>Temporarios</Link>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="section" aria-labelledby="comprar">
        <h2 id="comprar" className="h2">Cómo comprar desde otra provincia o desde el exterior</h2>
        <ol style={{ maxWidth: 760, lineHeight: 1.7, paddingLeft: 20 }}>
          <li><b>Buscá y creá alertas.</b> En el <Link href="/buscar">buscador</Link> filtrá por zona, precio y dormitorios, y creá una alerta: te avisamos cuando entra una propiedad nueva.</li>
          <li><b>Pedí un recorrido por video.</b> Escribile a la inmobiliaria desde la ficha y pedí una videollamada caminando la casa y la cuadra. Preguntá por expensas, impuestos y servicios.</li>
          <li><b>Si podés, vení a ver las finalistas.</b> Un fin de semana alcanza para ver tres o cuatro propiedades y recorrer el barrio de día y de noche.</li>
          <li><b>Reserva por escrito.</b> Si decidís avanzar, la inmobiliaria te va a pedir una reserva. Que quede por escrito el precio, el plazo y qué pasa con la plata si la operación no se hace.</li>
          <li><b>Escribano.</b> El escribano revisa que la propiedad no tenga deudas ni problemas en los papeles y hace la escritura. Pedile antes el total de gastos (honorarios, impuestos y comisión) para no tener sorpresas.</li>
          <li><b>Firmar a distancia.</b> Si no podés viajar para la firma, podés dar un poder ante un escribano de tu ciudad o, si vivís afuera, ante el consulado argentino. Si sos extranjero vas a necesitar CDI o CUIT.</li>
        </ol>
      </section>

      <section className="section" aria-labelledby="alquilar">
        <h2 id="alquilar" className="h2">Alquilar antes de decidir</h2>
        <p style={{ maxWidth: 760 }}>
          Si no conocés Mendoza, un <Link href={landingPath({ op: 'temporario' })}>alquiler temporario</Link> de uno o dos meses es la mejor forma de probar barrios antes de firmar algo largo. Para un <Link href={landingPath({ op: 'alquiler' })}>alquiler tradicional</Link> te van a pedir una garantía: si no tenés una propiedad en Mendoza, existen los seguros de caución. Mirá las opciones en <Link href="/servicios">servicios</Link>.
        </p>
      </section>

      <section className="section" aria-labelledby="faq">
        <h2 id="faq" className="h2">Preguntas frecuentes</h2>
        <div style={{ maxWidth: 760 }}>
          {FAQ.map((f) => (
            <details key={f.q} style={{ padding: '10px 0', borderBottom: '1px solid var(--line, rgba(127,127,127,.25))' }}>
              <summary style={{ fontWeight: 700, cursor: 'pointer' }}>{f.q}</summary>
              <p style={{ margin: '8px 0 0' }}>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="section">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={landingPath({ op: 'venta' })} className="btn btn-dark">Ver propiedades en venta en Mendoza</Link>
          <Link href="/busca-tu-casa" className="btn btn-line">Buscá tu casa según dónde trabajás</Link>
        </div>
      </section>
    </main>
  );
}
