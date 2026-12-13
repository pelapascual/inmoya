import Link from 'next/link';
import { Stage } from './Stage';
import { NewsTabs } from './NewsTabs';
import { BannerSlot } from '@/components/ads/Banner';
import { ColsPicker } from '@/components/ColsPicker';
import { OwnerCards } from './OwnerCards';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONE_ART } from '@/lib/zone-art';
import { connection } from 'next/server';
import { getHomeContent } from '@/lib/server/home-content';
import { homeFeatured } from '@/lib/server/featured';
import { publicProps } from '@/lib/server/listings';

export async function RegionHome({ regionName, countryName }: { regionName: string; countryName: string }) {
  await connection();
  const h = getHomeContent();
  // Las propiedades destacadas de verdad van primero, en el orden del super admin; las cargadas a mano completan.
  const dest = homeFeatured(h.destacados.items);
  return (
    <>
      <Stage regionName={regionName} countryName={countryName} hero={h.hero} />

      <main className="wrap">
        {h.novedades.show && <NewsTabs eyebrow={h.novedades.eyebrow} title={h.novedades.title} live={publicProps().slice(0, 300)} />}

        <BannerSlot slot="home_hero" className="section" hideLibre />

        {h.destacados.show && dest.length > 0 && <section className="section reveal" aria-label="Destacados">
          <div className="section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="h2">{h.destacados.title}</h2>
              <span className="ad-tag">Publicidad</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span className="small">{h.destacados.note}</span>
              <ColsPicker />
            </div>
          </div>
          <div className="grid-cards">
            {dest.map((f) => (
              <Link key={(f.link || "") + f.title} href={f.link || `/buscar?zonas=${f.zone}`} className="pcard" data-track="featured" data-label={f.title}>
                <div className="cover" style={{ background: (ZONE_ART[f.zone] ?? ZONE_ART.ciudad).bg }}>
                  {f.photo
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={f.photo + '-800.webp'} alt="" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                    : <ZoneArt id={ZONE_ART[f.zone] ? f.zone : 'ciudad'} className="art" />}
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
