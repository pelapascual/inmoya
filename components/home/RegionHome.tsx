import Link from 'next/link';
import { DEFAULT_PLANS } from '@/lib/plans';
import { Stage } from './Stage';
import { RegionsGrid } from './RegionsGrid';
import { NewsTabs } from './NewsTabs';
import { CreditSim } from './CreditSim';
import { BannerSlot } from '@/components/ads/Banner';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONES, avgM2, countByZone } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import { connection } from 'next/server';
import { getHomeContent } from '@/lib/server/home-content';
import { homeFeatured } from '@/lib/server/featured';

// Íconos y colores de cada servicio (los textos se editan desde el super admin).
const SERVICE_LOOK = [
  { bg: '#E7F5EF', fg: '#0B6B53', icon: 'M3 21h18M5 21V10l7-5 7 5v11M9 21v-6h6v6' },
  { bg: '#E3E8F7', fg: '#34508A', icon: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z' },
  { bg: '#F5E6DA', fg: '#9A3412', icon: 'M4 20h16M7 16V9M12 16V5M17 16v-4' },
  { bg: '#E9E4F2', fg: '#5B3F8C', icon: 'M2 7h11v10H2zM13 10h5l3 3v4h-8M6 19a2 2 0 1 0 .01 0M17 19a2 2 0 1 0 .01 0' },
  { bg: '#F2EBD9', fg: '#7A5A14', icon: 'M6 3h9l3 3v15H6zM9 10h6M9 14h6M9 18h3' },
  { bg: '#E0EEF2', fg: '#1F6378', icon: 'M14 4l6 6-10 10H4v-6zM12 6l6 6' },
];

const counts = countByZone('venta');

export async function RegionHome({ regionName, countryName }: { regionName: string; countryName: string }) {
  await connection();
  const h = getHomeContent();
  // Las propiedades destacadas de verdad van primero, en el orden del super admin; las cargadas a mano completan.
  const dest = homeFeatured(h.destacados.items);
  return (
    <>
      <Stage regionName={regionName} countryName={countryName} hero={h.hero} />

      <main className="wrap">
        <section id="explorar" aria-label="Explorá por zona" className="panel zone-strip">
          <div className="section-head" style={{ marginBottom: 14 }}>
            <h2 className="h2" style={{ fontSize: 22 }}>{h.zonas.title}</h2>
            <span className="small">{h.zonas.sub}</span>
          </div>
          <div className="zone-grid">
            {ZONES.map((z) => (
              <Link key={z.id} href={`/buscar?zonas=${z.id}`} className="zcard" style={{ background: ZONE_ART[z.id].bg }} data-track="zone_card" data-label={z.name}>
                <ZoneArt id={z.id} />
                <strong>{z.name}</strong>
                <span>{counts[z.id]} en venta</span>
                <span>USD {Math.round(avgM2('venta', z.id)).toLocaleString('es-AR')}/m²</span>
              </Link>
            ))}
          </div>
        </section>

        <BannerSlot slot="home_hero" className="section" />

        {h.destacados.show && dest.length > 0 && <section className="section reveal" aria-label="Destacados">
          <div className="section-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <h2 className="h2">{h.destacados.title}</h2>
              <span className="ad-tag">Publicidad</span>
            </div>
            <span className="small">{h.destacados.note}</span>
          </div>
          <div className="grid-cards" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
            {dest.map((f) => (
              <Link key={(f.link || "") + f.title} href={f.link || `/buscar?zonas=${f.zone}`} className="pcard" data-track="featured" data-label={f.title}>
                <div className="cover" style={{ background: (ZONE_ART[f.zone] ?? ZONE_ART.ciudad).bg, height: 190 }}>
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

        <BannerSlot slot="home_mid" className="section" />

        {h.novedades.show && <NewsTabs eyebrow={h.novedades.eyebrow} title={h.novedades.title} />}

        {h.servicios.show && <section id="servicios" className="section reveal" aria-label="Servicios">
          <div className="section-head">
            <div>
              <p className="eyebrow">{h.servicios.eyebrow}</p>
              <h2 className="h2">{h.servicios.title}</h2>
              {h.servicios.sub && <p className="muted" style={{ margin: '6px 0 0' }}>{h.servicios.sub}</p>}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 20, alignItems: 'start' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 14 }}>
               {h.servicios.items.map((it, n) => ({ ...SERVICE_LOOK[n % SERVICE_LOOK.length], ...it })).map((v) => (
                <a key={v.title} href={v.link || '#'} className="pcard" style={{ padding: 16, gap: 8 }} data-track="service" data-label={v.title}>
                  <span style={{ width: 48, height: 48, borderRadius: 14, background: v.bg, display: 'grid', placeItems: 'center' }}>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke={v.fg} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d={v.icon} />
                    </svg>
                  </span>
                  <strong style={{ fontSize: 16 }}>{v.title}</strong>
                  <span className="small">{v.text}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--green-d)', marginTop: 'auto' }}>{v.cta} →</span>
                </a>
              ))}
            </div>
            <CreditSim />
          </div>
        </section>}

        {h.inmos.show && <section id="inmobiliarias" className="section reveal" aria-label="Para inmobiliarias" style={{ background: 'var(--malbec-bg)', borderRadius: 24, padding: 32, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center' }}>
          <div style={{ flex: '1 1 420px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p className="eyebrow">{h.inmos.eyebrow}</p>
            <h2 className="h2" style={{ fontSize: 32, color: 'var(--malbec)' }}>{h.inmos.title}</h2>
            <p style={{ margin: 0, color: '#4A2238' }}>{h.inmos.text}</p>
          </div>
          <div style={{ flex: '1 1 420px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
            <div className="panel" style={{ padding: 14, border: 'none' }}>
              <strong style={{ display: 'block' }}>Aviso suelto</strong>
              <span className="small">$ 3.000 por 30 días · sin plan</span>
            </div>
            {DEFAULT_PLANS.filter((p) => ['basico', 'pro', 'full', 'inmo'].includes(p.id)).map((p) => (
              <div key={p.id} className="panel" style={{ padding: 14, border: p.id === 'pro' ? '2px solid var(--malbec)' : 'none' }}>
                <strong style={{ display: 'block' }}>{p.name}</strong>
                <span className="small">$ {p.price.toLocaleString('es-AR')}/mes + IVA · {p.limit == null ? 'avisos ilimitados' : `hasta ${p.limit} avisos`}{p.featured ? ` · ${p.featured} destacados` : ''}</span>
              </div>
            ))}
          </div>
          <Link href="/sumate" className="btn btn-primary" data-track="registrar_inmo">
            {h.inmos.cta}
          </Link>
        </section>}

        <RegionsGrid />
      </main>
    </>
  );
}
