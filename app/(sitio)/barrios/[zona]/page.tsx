import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { connection } from 'next/server';
import { ZONES } from '@/lib/data';
import { GUIA_ZONA } from '@/lib/guias-zonas';
import { OG_LOGO, conMendoza, guiaPath, zoneBySlug, zoneSeoName } from '@/lib/seo';
import { geoNow } from '@/lib/server/geo-state';
import { BarrioGuia } from '@/components/BarrioGuia';

type P = { params: Promise<{ zona: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const z = zoneBySlug((await params).zona);
  if (!z) return {};
  const name = zoneSeoName(z.id);
  const barrios = GUIA_ZONA[z.id]?.barrios.slice(0, 3).map((b) => b.name).join(', ');
  const title = `Vivir en ${z.region === 'gran-mendoza' ? conMendoza(name) : name}: barrios y cómo es la zona`;
  const description = `Cómo es vivir en ${name}: ${barrios ? `barrios (${barrios} y más), ` : ''}cómo moverse, qué hay cerca y las propiedades en venta y en alquiler.`;
  return {
    title,
    description,
    alternates: { canonical: guiaPath(z.id) },
    openGraph: { title, description, url: guiaPath(z.id), type: 'article', siteName: 'inmoya', locale: 'es_AR', images: [OG_LOGO] },
  };
}

export default async function Page({ params }: P) {
  await connection();
  const s = (await params).zona;
  // Direcciones viejas (/barrios/gc): van a la nueva con el nombre completo, que es como se busca.
  const vieja = ZONES.find((x) => x.id === s);
  if (vieja && guiaPath(vieja.id) !== `/barrios/${s}`) permanentRedirect(guiaPath(vieja.id));
  const z = zoneBySlug(s);
  if (!z || geoNow().offZones.includes(z.id)) notFound();
  return <BarrioGuia id={z.id} />;
}
