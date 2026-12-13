import type { Metadata } from 'next';
import { RegionHome } from '@/components/home/RegionHome';
import { DEFAULT_REGION, findRegion } from '@/lib/geo';
import { ldJson, orgLd } from '@/lib/seo';
import { getSetting } from '@/lib/server/db';

// Se rearma cada 5 minutos (así toma el código de Google Search Console que se carga en el super admin).
export const revalidate = 300;

export function generateMetadata(): Metadata {
  let google = '';
  try {
    google = getSetting<string>('seo_google', '');
  } catch {}
  return {
    title: { absolute: 'inmoya · Casas, departamentos y terrenos en venta y alquiler en Mendoza' },
    description: 'Todas las inmobiliarias de Mendoza en un solo lugar: casas, departamentos, PH y terrenos en venta y alquiler en Ciudad, Godoy Cruz, Guaymallén, Las Heras, Maipú, Chacras y Luján. Cada propiedad una sola vez, con el precio del barrio al lado.',
    alternates: { canonical: '/' },
    ...(google ? { verification: { google } } : {}),
  };
}

export default function Home() {
  const r = findRegion(DEFAULT_REGION.country, DEFAULT_REGION.province, DEFAULT_REGION.region)!;
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(orgLd()) }} />
      <RegionHome regionName={r.region.name} countryName={r.country.name} region={r.region.slug} />
    </>
  );
}
