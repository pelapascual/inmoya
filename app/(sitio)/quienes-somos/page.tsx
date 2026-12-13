import type { Metadata } from 'next';
import Link from 'next/link';
import { ZONE_SEO } from '@/lib/seo';
import { ZONES } from '@/lib/data';

// Quién está detrás del sitio: a Google le importa mucho en temas de plata y vivienda.
export const metadata: Metadata = {
  title: 'Quiénes somos',
  description: 'inmoya es el portal inmobiliario de Gran Mendoza: todas las inmobiliarias en un solo lugar, cada propiedad una sola vez y el precio del m² comparado con el barrio.',
  alternates: { canonical: '/quienes-somos' },
};

export default function QuienesSomos() {
  return (
    <main className="wrap" style={{ paddingTop: 20, paddingBottom: 48, maxWidth: 820 }}>
      <p className="eyebrow" style={{ margin: 0 }}>inmoya · Mendoza</p>
      <h1 className="display" style={{ margin: '6px 0 14px', fontSize: 'clamp(28px, 4vw, 42px)' }}>Quiénes somos</h1>
      <p>
        inmoya es un portal inmobiliario hecho en Mendoza y pensado solo para Gran Mendoza. Juntamos las propiedades de todas las inmobiliarias y corredores en un solo lugar para que buscar casa no sea abrir diez páginas distintas.
      </p>
      <h2 className="h2">Qué hacemos distinto</h2>
      <ul style={{ lineHeight: 1.8 }}>
        <li><b>Cada propiedad una sola vez.</b> Si varias inmobiliarias publican la misma casa, la ves una vez, con todas las que la ofrecen.</li>
        <li><b>El precio del barrio al lado.</b> Cada aviso muestra cómo está su precio por m² comparado con el promedio de la zona.</li>
        <li><b>Sin avisos pagos colados.</b> Lo que buscás aparece por lo que es, no por quién pagó más.</li>
        <li><b>Alertas gratis.</b> Te avisamos cuando entra una propiedad que coincide con lo que buscás.</li>
      </ul>
      <h2 className="h2">Dónde estamos</h2>
      <p>Cubrimos {ZONES.map((z) => ZONE_SEO[z.id].name).join(', ')}. Si venís de otra provincia o del exterior, empezá por la guía <Link href="/mudarse-a-mendoza">Mudarse a Mendoza</Link>.</p>
      <h2 className="h2">Contacto</h2>
      <p>
        Escribinos a <a href="mailto:hola@inmoya.com.ar">hola@inmoya.com.ar</a>. Si sos inmobiliaria o corredor, mirá <Link href="/para-inmobiliarias">los planes</Link> o <Link href="/sumate">sumate acá</Link>. Si sos dueño, podés <Link href="/publica-tu-casa">publicar tu casa</Link>.
      </p>
    </main>
  );
}
