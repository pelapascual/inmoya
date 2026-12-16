import type { Metadata } from 'next';
import Link from 'next/link';
import { faqLd, ldJson } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Ayuda y preguntas frecuentes',
  description: 'Cómo buscar propiedades en inmoya, crear alertas, contactar a una inmobiliaria, publicar tu propiedad o denunciar un aviso.',
  alternates: { canonical: '/ayuda' },
};

const DENUNCIA = 'mailto:hola@inmoya.com.ar?subject=' + encodeURIComponent('Denunciar un aviso');

const FAQ: { q: string; a: string; extra?: React.ReactNode }[] = [
  { q: '¿Cómo busco una propiedad?', a: 'Entrá al buscador y elegí si querés comprar, alquilar o un temporario. Después filtrá por zona, barrio, precio, dormitorios y lo que necesites (cochera, pileta, mascotas).', extra: <Link href="/buscar">Ir al buscador</Link> },
  { q: '¿Cómo creo una alerta?', a: 'Hacé una búsqueda con los filtros que quieras y tocá el botón para crear una alerta. Te avisamos cuando entre una propiedad nueva que coincida. Es gratis y la podés cancelar cuando quieras.' },
  { q: '¿Cómo contacto a la inmobiliaria?', a: 'En la ficha de cada propiedad está el botón para escribirle a la inmobiliaria o al corredor que la publica. El contacto es directo con ellos.' },
  { q: '¿inmoya cobra algo por buscar?', a: 'No. Buscar, guardar favoritos y crear alertas es gratis.' },
  { q: 'Soy inmobiliaria o corredor, ¿cómo publico?', a: 'Sumate desde la página para inmobiliarias. En un minuto creás tu cuenta y podés cargar o importar todas tus propiedades.', extra: <Link href="/para-inmobiliarias">Ver planes para inmobiliarias</Link> },
  { q: 'Soy dueño, ¿puedo publicar mi casa?', a: 'Sí, desde Publicá tu casa.', extra: <Link href="/publica-tu-casa">Publicar mi casa</Link> },
  { q: 'Encontré un aviso con datos falsos o que ya no existe', a: 'Escribinos con el link del aviso y lo revisamos.', extra: <a href={DENUNCIA}>Denunciar un aviso</a> },
  { q: 'Vengo de otra provincia o del exterior', a: 'Armamos una guía con las zonas, los precios del m² y los pasos para comprar o alquilar a distancia.', extra: <Link href="/mudarse-a-mendoza">Mudarse a Mendoza</Link> },
];

export default function Ayuda() {
  return (
    <main className="wrap" style={{ paddingTop: 20, paddingBottom: 48, maxWidth: 820 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(faqLd(FAQ)) }} />
      <h1 className="display" style={{ margin: '6px 0 14px', fontSize: 'clamp(28px, 4vw, 42px)' }}>Ayuda</h1>
      {FAQ.map((f) => (
        <details key={f.q} style={{ padding: '12px 0', borderBottom: '1px solid var(--line, rgba(127,127,127,.25))' }}>
          <summary style={{ fontWeight: 700, cursor: 'pointer' }}>{f.q}</summary>
          <p style={{ margin: '8px 0 0' }}>{f.a}</p>
          {f.extra && <p style={{ margin: '6px 0 0' }}>{f.extra}</p>}
        </details>
      ))}
      <p style={{ marginTop: 24 }}>¿No encontraste lo que buscabas? Escribinos a <a href="mailto:hola@inmoya.com.ar">hola@inmoya.com.ar</a>.</p>
    </main>
  );
}
