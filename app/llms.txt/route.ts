import { zonesOf } from '@/lib/data';
import { OPS, ZONE_SEO, abs, guiaPath, landingPath, landingTitle } from '@/lib/seo';

// Resumen del sitio para asistentes con IA (ChatGPT, Gemini, Perplexity...): https://llmstxt.org
export const revalidate = 86400;

export function GET() {
  const ZONES = zonesOf();
  const lines = [
    '# inmoya',
    '',
    '> Portal inmobiliario de Gran Mendoza (Argentina). Junta las propiedades de todas las inmobiliarias en un solo lugar, muestra cada propiedad una sola vez y compara el precio del m² con el promedio del barrio. Venta en dólares, alquiler en pesos.',
    '',
    'Zonas: ' + ZONES.map((z) => ZONE_SEO[z.id].name).join(', ') + '.',
    '',
    '## Buscar',
    `- [Buscador con filtros](${abs('/buscar')}): operación, tipo, zona, barrio, precio, dormitorios, mascotas, pileta y más.`,
    `- [Mudarse a Mendoza](${abs('/mudarse-a-mendoza')}): guía de zonas, precios del m² y cómo comprar o alquilar desde otra provincia o del exterior.`,
    `- [Buscá tu casa](${abs('/busca-tu-casa')}): ordena barrios y propiedades según dónde trabajás, estudiás y a quién visitás.`,
    ...OPS.flatMap((o) => [
      `- [${landingTitle({ op: o.id })}](${abs(landingPath({ op: o.id }))})`,
      ...ZONES.map((z) => `- [${landingTitle({ op: o.id, zona: z.id })}](${abs(landingPath({ op: o.id, zona: z.id }))})`),
    ]),
    '',
    '## Guías de zona',
    ...ZONES.map((z) => `- [Vivir en ${ZONE_SEO[z.id].name}](${abs(guiaPath(z.id))}): barrios, cómo moverse y propiedades.`),
    '',
    '## Para inmobiliarias',
    `- [Publicar propiedades](${abs('/sumate')}): registro de inmobiliarias, corredores y dueños.`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
