import Link from 'next/link';
import { Stage } from './Stage';
import { NewsTabs } from './NewsTabs';
import { BannerSlot } from '@/components/ads/Banner';
import { OwnerCards } from './OwnerCards';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONE_ART } from '@/lib/zone-art';
import { connection } from 'next/server';
import { getHomeContent } from '@/lib/server/home-content';

export async function RegionHome({ regionName, countryName }: { regionName: string; countryName: string }) {
  await connection();
  const h = getHomeContent();
  return (
    <>
      <Stage regionName={regionName} countryName={countryName} hero={h.hero} />

      <main className="wrap">
        {h.novedades.show && <NewsTabs eyebrow={h.novedades.eyebrow} title={h.novedades.title} />}

        <BannerSlot slot="home_hero" className="section" hideLibre />

        {h.destacados.show && h.destacados.items.length > 0 && <section className="section reveal" aria-label="Destacados">
          <div className="section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="h2">{h.destacados.title}</h2>
              <span className="ad-tag">Publicidad</span>
            </div>
            <span className="small">{h.destacados.note}</span>
          </div>
          <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {h.destacados.items.map((f) => (
              <Link key={f.title} href={f.link || `/buscar?zonas=${f.zone}`} className="pcard" data-track="featured" data-label={f.title}>
                <div className="cover" style={{ background: (ZONE_ART[f.zone] ?? ZONE_ART.ciudad).bg, height: 190 }}>
                  <ZoneArt id={ZONE_ART[f.zone] ? f.zone : 'ciudad'} className="art" />
                  <div className="tl">
                    <span className="badge dark">{f.kind}</span>
                  </div>
                </div>
                <div className="pbody">
                  <span className="small">{f.where}</span>
                  <strong style={{ fontSize: 18 }}>{f.title}</strong>
                  <span className="price">{f.price}</span>
                  <span className="small">{f.detail}</span>
                  <span className="tiny" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 8, marginTop: 4 }}>{f.by}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>}

        <BannerSlot slot="home_mid" className="section" hideLibre />

        <OwnerCards servicios={h.servicios.show} inmos={h.inmos.show} />
      </main>
    </>
  );
}
