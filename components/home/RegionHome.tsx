import Link from 'next/link';
import { Fragment } from 'react';
import { IconInstagram } from '@/components/Icons';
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
import { countByZone, demosFor, freshDays, zonesOf } from '@/lib/data';
import { shelfPick } from '@/lib/home-shelf';
import { geoShows } from '@/lib/geo-state';
import { geoNow } from '@/lib/server/geo-state';
import { homeOrder } from '@/lib/home-content';
import { kindLabel } from '@/lib/plans';
import type { Prop } from '@/lib/types';
import { siteReviews, siteReviewStats } from '@/lib/server/opiniones';
import { OpinionCard, StarsLine } from '@/components/opiniones/OpinionCard';

export async function RegionHome({ regionName, countryName, region = 'gran-mendoza' }: { regionName: string; countryName: string; region?: string }) {
  await connection();
  const h = getHomeContent();
  // Las propiedades destacadas de verdad van primero, en el orden del super admin; las cargadas a mano completan.
  const gv = geoNow();
  const regZones = new Set(zonesOf(region).map((z) => z.id as string).filter((id) => !gv.offZones.includes(id)));
  // Cada región muestra solo lo suyo.
  const inReg = (p: Prop) => (p.region || 'gran-mendoza') === region && geoShows(gv, p);
  // Los temporarios van aparte, en su propia fila; las demás filas muestran solo venta y alquiler.
  const isTemp = (p: Prop) => p.op === 'temporario';
  const liveAll = publicProps().filter(inReg);
  const demoAll = demosFor(liveAll).filter(inReg);
  // Los destacados de ejemplo también se van cuando la zona ya tiene una venta real.
  const sells = new Set(liveAll.filter((p) => p.op === 'venta').map((p) => p.zona));
  const dest = homeFeatured(h.destacados.items).filter((f) => regZones.has(f.zone) && !(/ejemplo/i.test(f.by) && sells.has(f.zone)));
  const live = liveAll.filter((p) => !isTemp(p));
  const demo = demoAll.filter((p) => !isTemp(p));
  const all: Prop[] = [...live, ...demo];
  const byNew = (a: Prop, b: Prop) => freshDays(a) - freshDays(b);
  const temps: Prop[] = [...liveAll.filter(isTemp).sort(byNew), ...demoAll.filter(isTemp).sort(byNew)];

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
        list={shelfPick([...[...live].sort(byNew), ...[...demo].sort(byNew)], true)} />
    ),
    vistos: () => {
      if (!h.vistos.show) return null;
      const rows = db().prepare("SELECT prop_id, COUNT(*) n FROM events WHERE type = 'ficha_view' AND ts > ? AND prop_id IS NOT NULL GROUP BY prop_id").all(now() - 30 * 864e5) as { prop_id: number; n: number }[];
      const views = new Map(rows.map((r) => [r.prop_id, r.n]));
      const list = all.filter((p) => views.has(p.id)).sort((a, b) => views.get(b.id)! - views.get(a.id)!);
      return list.length >= 4 && <NewsTabs id="mas-vistos" eyebrow="Lo que más miran" title={h.vistos.title} note="Las fichas más abiertas en los últimos 30 días." list={shelfPick(list)} sort="vistas" />;
    },
    // Todavía no hay reseñas de propiedades: la fila aparece sola cuando las haya.
    puntuados: () => {
      // Aparece solo cuando hay al menos 3 propiedades con opiniones publicadas.
      if (!h.puntuados.show) return null;
      const rated = live.filter((p) => p.rating).sort((a, b) => b.rating!.avg - a.rating!.avg || b.rating!.n - a.rating!.n);
      if (rated.length < 3) return null;
      return <NewsTabs id="puntuados" eyebrow="Con opiniones" title={h.puntuados.title} note="Las mejor puntuadas por quienes las visitaron o se alojaron." list={shelfPick(rated)} sort="puntaje" />;
    },
    descubri: () => {
      if (!h.descubri.show) return null;
      const list = [...all];
      for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
      return <NewsTabs id="descubri" eyebrow="Para curiosear" title={h.descubri.title} note="Una mezcla al azar que cambia cada vez que entrás." list={shelfPick(list)} sort="" />;
    },
    zonas: () => h.zonas2.show && (
      <NewsTabs id="por-zona" by="zona" eyebrow="Barrio por barrio" title={h.zonas2.title} allLabel="Todas las zonas" sort=""
        list={shelfPick([...[...live].sort(byNew), ...[...demo].sort(byNew)], false, 10, 'zona')} />
    ),
    inmos: () => h.inmos2.show && (
      <NewsTabs id="por-inmo" by="inmo" eyebrow="Quién publica" title={h.inmos2.title} allLabel="Todas" sort=""
        list={shelfPick([...[...live].sort(byNew), ...[...demo].sort(byNew)], false, 10, 'inmo')} />
    ),
    instagram: () => h.social.show && h.social.instagram && (
      <section className="section reveal ig-band" aria-label="Instagram de InmoYa">
        <div className="section-head">
          <div>
            <p className="eyebrow">Seguinos</p>
            <h2 className="h2">@{h.social.instagram}</h2>
            <p className="small" style={{ margin: '4px 0 0' }}>Casas nuevas, barrios, consejos y novedades, todos los días en Instagram.</p>
          </div>
          <a className="btn btn-primary" href={`https://www.instagram.com/${h.social.instagram}/`} target="_blank" rel="noopener noreferrer" data-track="home_instagram"><IconInstagram size={18} /> Seguir en Instagram</a>
        </div>
        {h.social.posts.length > 0 && (
          <div className="ig-posts">
            {h.social.posts.map((u) => {
              const m = u.match(/instagram\.com\/(p|reel)\/([\w-]+)/);
              return m && <iframe key={u} src={`https://www.instagram.com/${m[1]}/${m[2]}/embed`} title="Posteo de Instagram de InmoYa" loading="lazy" allowTransparency scrolling="no" />;
            })}
          </div>
        )}
      </section>
    ),
    sumate: () => h.sumate.show && (
      <section className="section reveal" aria-label="Sumá lo tuyo">
        <div className="sumate-rot">
          <div className="sumate-band s1">
            <div className="sumate-copy"><strong>{h.sumate.title}</strong>{h.sumate.text && <span>{h.sumate.text}</span>}</div>
            <div className="sumate-btns">
              <Link href="/publica-tu-casa" data-track="home_sumate" data-label="casa"><b aria-hidden="true">🏠</b>Tu casa</Link>
              <Link href="/sumate?tipo=inmobiliaria" data-track="home_sumate" data-label="inmobiliaria"><b aria-hidden="true">🔑</b>Tu inmobiliaria</Link>
              <Link href="/sumate?tipo=comercio" data-track="home_sumate" data-label="comercio"><b aria-hidden="true">🛋️</b>Tu comercio</Link>
              <Link href="/sumate?tipo=servicios" data-track="home_sumate" data-label="servicio"><b aria-hidden="true">🧰</b>Tu servicio</Link>
            </div>
          </div>
          <div className="sumate-band s2">
            <div className="sumate-copy"><strong>{h.sumate.inmoTitle}</strong>{h.sumate.inmoText && <span>{h.sumate.inmoText}</span>}</div>
            <div className="sumate-btns one">
              <Link href="/sumate?tipo=inmobiliaria" data-track="home_sumate" data-label="inmo2"><b aria-hidden="true">🔑</b>Sumá tu inmobiliaria</Link>
              <Link href="/para-inmobiliarias" data-track="home_sumate" data-label="planes"><b aria-hidden="true">📥</b>Importar y ver planes</Link>
            </div>
          </div>
          <span className="sumate-dots" aria-hidden="true"><i /><i /></span>
        </div>
      </section>
    ),
    franquicia: () => h.franquicia.show && (
      <section className="section reveal" aria-label="Franquicias">
        <Link href="/franquicias" className="franq-band" data-track="home_franquicia">
          <div><strong>{h.franquicia.title}</strong><br /><span>{h.franquicia.text}</span></div>
          <b>Quiero saber más →</b>
        </Link>
      </section>
    ),
    negocios: () => h.negocios.show && <Negocios title={h.negocios.title} />,
    opiniones: () => h.opiniones.show && <Opiniones title={h.opiniones.title} />,
    // Todos los temporarios juntos, con pestañas por zona. De fábrica va al final de la portada.
    temporarios: () => h.temporarios.show && temps.length > 0 && (
      <NewsTabs id="temporarios" className="temp-band" by="zona" base="op=temporario" eyebrow={h.temporarios.eyebrow} title={h.temporarios.title}
        note="Para vacaciones, trabajo o una estadía corta: por noche, semana o mes." allLabel="Todas las zonas" sort=""
        list={shelfPick(temps, false, 10, 'zona')} />
    ),
  };
  const order = homeOrder(h.orden.ids);

  return (
    <>
      <Stage regionName={regionName} countryName={countryName} hero={h.hero} region={region} offZones={gv.offZones} counts={countByZone('venta', all)} countsA={countByZone('alquiler', all)} />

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
          <p className="small" style={{ margin: '4px 0 0' }}>Mudanzas, escribanías, arquitectos, muebles, deco y más. Lo último que se sumó. <Link href="/negocios" data-track="home_guia_negocios">Ver la guía por categoría y zona →</Link></p>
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

/** Opiniones de inmoya ya aprobadas por el super admin. Sin ninguna, una invitación a dejar la primera (nunca inventadas). */
function Opiniones({ title }: { title: string }) {
  const st = siteReviewStats();
  if (!st.n) return (
    <section className="section reveal" aria-label={title}>
      <div className="op-invite">
        <div><strong>¿Usaste inmoya? Contanos cómo te fue.</strong><span className="small">Compraste, vendiste, alquilaste o publicaste: tu opinión ayuda a otros y nos ayuda a mejorar.</span></div>
        <Link href="/opiniones#dejar" className="btn btn-primary" data-track="home_opinion" data-label="primera">Dejar la primera opinión</Link>
      </div>
    </section>
  );
  const list = siteReviews({ limit: 6 });
  return (
    <section className="section reveal op-home" aria-label={title}>
      <div className="section-head">
        <div>
          <p className="eyebrow">Opiniones</p>
          <h2 className="h2">{title}</h2>
          <p className="small" style={{ margin: '4px 0 0', display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <StarsLine n={st.avg} size={15} /> <b>{st.avg.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b> de 5 · {st.n} {st.n === 1 ? 'opinión' : 'opiniones'} de quienes compraron, vendieron, alquilaron o publicaron
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <Link href="/opiniones" className="btn btn-line" data-track="home_opinion" data-label="ver">Ver todas</Link>
          <Link href="/opiniones#dejar" className="btn btn-primary" data-track="home_opinion" data-label="dejar">Dejar la mía</Link>
        </div>
      </div>
      <div className="op-grid">{list.map((r) => <OpinionCard key={r.id} r={r} clamp />)}</div>
    </section>
  );
}
