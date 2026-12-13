import Link from 'next/link';
import { Fragment } from 'react';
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
import { db, now } from '@/lib/server/db';
import { PROPS, freshDays } from '@/lib/data';
import { shelfPick } from '@/lib/home-shelf';
import { homeOrder } from '@/lib/home-content';
import { kindLabel } from '@/lib/plans';
import type { Prop } from '@/lib/types';

export async function RegionHome({ regionName, countryName }: { regionName: string; countryName: string }) {
  await connection();
  const h = getHomeContent();
  // Las propiedades destacadas de verdad van primero, en el orden del super admin; las cargadas a mano completan.
  const dest = homeFeatured(h.destacados.items);
  const live = publicProps();
  const all: Prop[] = [...live, ...PROPS];
  const byNew = (a: Prop, b: Prop) => freshDays(a) - freshDays(b);

  const sections: Record<string, () => React.ReactNode> = {
    destacados: () => h.destacados.show && dest.length > 0 && (
      <section className="section reveal" aria-label="Destacados">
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
              {/ejemplo/i.test(f.by) && <div className="demo-band">DEMO · ejemplo</div>}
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
      </section>
    ),
    // Lo nuevo: las de los negocios primero (un refresh las vuelve a poner arriba), después las de ejemplo.
    nuevos: () => h.novedades.show && (
      <NewsTabs id="novedades" eyebrow={h.novedades.eyebrow} title={h.novedades.title} allLabel="Recién publicadas" extras
        list={shelfPick([...[...live].sort(byNew), ...[...PROPS].sort(byNew)], true)} />
    ),
    vistos: () => {
      if (!h.vistos.show) return null;
      const rows = db().prepare("SELECT prop_id, COUNT(*) n FROM events WHERE type = 'ficha_view' AND ts > ? AND prop_id IS NOT NULL GROUP BY prop_id").all(now() - 30 * 864e5) as { prop_id: number; n: number }[];
      const views = new Map(rows.map((r) => [r.prop_id, r.n]));
      const list = all.filter((p) => views.has(p.id)).sort((a, b) => views.get(b.id)! - views.get(a.id)!);
      return list.length >= 4 && <NewsTabs id="mas-vistos" eyebrow="Lo que más miran" title={h.vistos.title} note="Las fichas más abiertas en los últimos 30 días." list={shelfPick(list)} sort="" />;
    },
    // Todavía no hay reseñas de propiedades: la fila aparece sola cuando las haya.
    puntuados: () => null,
    descubri: () => {
      if (!h.descubri.show) return null;
      const list = [...all];
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      return <NewsTabs id="descubri" eyebrow="Para curiosear" title={h.descubri.title} note="Una mezcla al azar que cambia cada vez que entrás." list={shelfPick(list)} sort="" />;
    },
    negocios: () => h.negocios.show && <Negocios title={h.negocios.title} />,
  };
  const order = homeOrder(h.orden.ids);

  return (
    <>
      <Stage regionName={regionName} countryName={countryName} hero={h.hero} />

      <main className="wrap">
        {order.map((id, i) => (
          <Fragment key={id}>
            {sections[id]?.()}
            {i === 0 && <BannerSlot slot="home_hero" className="section" hideLibre />}
            {i === 2 && <BannerSlot slot="home_mid" className="section" hideLibre />}
          </Fragment>
        ))}

        <OwnerCards servicios={h.servicios.show} inmos={h.inmos.show} />
      </main>
    </>
  );
}

type Biz = { id: number; name: string; slug: string; kind: string; about: string | null; zones: string; verified: number; created_at: number };

/** Servicios y comercios: lo último que se sumó, más una tarjeta para sumarse. */
function Negocios({ title }: { title: string }) {
  const list = db().prepare(
    "SELECT id, name, slug, kind, about, zones, verified, created_at FROM businesses WHERE status = 'activo' AND kind IN ('servicios','comercio') ORDER BY created_at DESC LIMIT 11",
  ).all() as unknown as Biz[];
  return (
    <section className="section reveal" aria-label={title}>
      <div className="section-head">
        <div>
          <p className="eyebrow">Para tu casa</p>
          <h2 className="h2">{title}</h2>
          <p className="small" style={{ margin: '4px 0 0' }}>Mudanzas, escribanías, arquitectos, muebles, deco y más. Lo último que se sumó.</p>
        </div>
        <ColsPicker />
      </div>
      <div className="grid-cards">
        {list.map((b) => (
          <Link key={b.id} href={`/inmobiliaria/${b.slug}`} className="pcard biz-card" data-track="home_negocio" data-label={b.name}>
            <div className="pbody">
              <span className="biz-av" aria-hidden="true">{b.name.trim().slice(0, 1).toUpperCase()}</span>
              <strong style={{ fontSize: 17 }}>{b.name}</strong>
              <span className="small">{kindLabel(b.kind)}{b.verified ? ' · ✓ Verificado' : ''}</span>
              {b.about && <span className="small" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{b.about}</span>}
            </div>
          </Link>
        ))}
        <Link href="/sumate?tipo=servicios" className="pcard biz-card biz-join" data-track="home_negocio_sumate">
          <div className="pbody">
            <span className="biz-av" aria-hidden="true">+</span>
            <strong style={{ fontSize: 17 }}>¿Tenés un servicio o comercio?</strong>
            <span className="small">Sumalo en un minuto y aparecé acá.</span>
          </div>
        </Link>
      </div>
    </section>
  );
}
