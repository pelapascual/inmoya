import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { RegionHome } from '@/components/home/RegionHome';
import { RegionsGrid } from '@/components/home/RegionsGrid';
import { allRegions, findRegion } from '@/lib/geo';

type P = { params: Promise<{ country: string; province: string; region: string }> };

export const dynamicParams = false;
export function generateStaticParams() {
  return allRegions().map(({ country, province, region }) => ({ country: country.code, province: province.slug, region: region.slug }));
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { country, province, region } = await params;
  const r = findRegion(country, province, region);
  if (!r) return {};
  // Gran Mendoza es la portada: esta dirección apunta a "/" para no duplicar. Las regiones que todavía no arrancan no se indexan.
  if (r.region.live) return { title: `Propiedades en ${r.region.name}, ${r.province.name}`, alternates: { canonical: country === 'ar' && province === 'mendoza' && region === 'gran-mendoza' ? '/' : `/${country}/${province}/${region}` } };
  return { title: `Propiedades en ${r.region.name}, ${r.province.name}`, robots: { index: false, follow: true } };
}

export default async function RegionPage({ params }: P) {
  const { country, province, region } = await params;
  const r = findRegion(country, province, region);
  if (!r) notFound();
  if (r.region.live) return <RegionHome regionName={r.region.name} countryName={r.country.name} region={r.region.slug} />;
  return (
    <main>
      <section className="stage" style={{ minHeight: '62svh' }}>
        <div className="stars" aria-hidden="true" />
        <div className="wrap stage-copy">
          <span className="region-pill"><span className="pin" aria-hidden="true" /> {r.province.name} · {r.country.name}</span>
          <h1>
            {r.region.name},
            <br />
            <em>muy pronto.</em>
          </h1>
          <p className="lead">Estamos sumando a las inmobiliarias de {r.region.name}. Si tenés una, te registrás en un minuto y empezás a publicar.</p>
          <div className="stage-alt" style={{ marginTop: 24 }}>
            <a href="https://claude.ai/artifact/K3rDocybfwvs8AU9vrn54D#registro" className="btn btn-primary" style={{ border: 'none' }}>Registrar mi inmobiliaria</a>
            <Link href="/" className="btn btn-line" style={{ border: 'none' }}>Ver Gran Mendoza</Link>
          </div>
        </div>
      </section>
      <div className="wrap">
        <RegionsGrid />
      </div>
    </main>
  );
}
