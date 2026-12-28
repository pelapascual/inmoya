import type { Metadata } from 'next';
import Link from 'next/link';
import { ZONES } from '@/lib/data';
import { connection } from 'next/server';
import { liveRegions } from '@/lib/geo';
import { geoNow } from '@/lib/server/geo-state';
import { guiaPath } from '@/lib/seo';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONE_ART } from '@/lib/zone-art';

export const metadata: Metadata = {
  title: 'Guías de barrios: cómo es vivir en cada zona',
  description: 'Guías de cada barrio y zona: cómo es vivir ahí, cómo moverse, qué hay cerca y las propiedades en venta y alquiler.',
  alternates: { canonical: '/barrios' },
};

export default async function Barrios() {
  await connection();
  const gv = geoNow();
  return (
    <main className="wrap guia">
      <h1 className="display" style={{ margin: '8px 0 4px' }}>Guías de barrios</h1>
      <p className="lead" style={{ marginTop: 0 }}>Cómo es vivir en cada zona, cómo moverse y qué hay cerca.</p>
      {gv.regions.map((g) => liveRegions().find((r) => r.region.slug === g.slug) ?? null).filter((r) => r !== null).map((r) => (
        <section key={r.region.slug} className="section">
          <h2 className="h2">{r.region.name} <span className="small muted">· {r.province.name}</span></h2>
          <div className="grid-cards">
            {ZONES.filter((z) => z.region === r.region.slug && !gv.offZones.includes(z.id)).map((z) => (
              <Link key={z.id} href={guiaPath(z.id)} className="pcard guia-card">
                <div className="cover" style={{ background: ZONE_ART[z.id].bg }}><ZoneArt id={z.id} className="art" /></div>
                <div className="pbody"><strong style={{ fontSize: 18 }}>Vivir en {z.name}</strong><span className="small">{z.blurb}</span></div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
