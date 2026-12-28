import Link from 'next/link';
import { ZONES, demosFor, fmtC, freshDays, zoneById } from '@/lib/data';
import { regionBySlug } from '@/lib/geo';
import { ZONE_SEO, breadcrumbLd, faqLd, guiaPath, landingPath, ldJson, slug, zoneSeoName } from '@/lib/seo';
import { GUIA_ZONA } from '@/lib/guias-zonas';
import { precioM2, precioTotal } from '@/lib/mercado';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONE_ART } from '@/lib/zone-art';
import { PropertyCard } from '@/components/PropertyCard';
import { PLACE_CATS } from '@/lib/places-cats';
import { db, getSetting } from '@/lib/server/db';
import { geoNow } from '@/lib/server/geo-state';
import { publicProps } from '@/lib/server/listings';
import type { Guias } from '@/lib/guias';
import type { Prop, ZoneId } from '@/lib/types';

// Guía de un barrio: cómo es vivir ahí, precios del m², qué hay cerca y las últimas propiedades.
export function BarrioGuia({ id }: { id: ZoneId }) {
  const z = zoneById(id);
  const reg = regionBySlug(z.region);
  const g = getSetting<Guias>('guias', {})[id];
  const intro = g?.intro || ZONE_SEO[id]?.text || z.blurb;
  const puntos = (g?.puntos ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
  const live = publicProps().filter((p) => p.zona === id);
  const all: Prop[] = [...live.sort((a, b) => freshDays(a) - freshDays(b)), ...demosFor(live).filter((p) => p.zona === id).sort((a, b) => freshDays(a) - freshDays(b))];
  // Los números salen solo de avisos reales; las de ejemplo pueden verse en las tarjetas, pero no cuentan.
  const n = (op: string) => live.filter((p) => p.op === op).length;
  const m2v = precioM2(live.filter((p) => p.op === 'venta'));
  const alq = precioTotal(live.filter((p) => p.op === 'alquiler'));
  const guia = GUIA_ZONA[id];
  const name = zoneSeoName(id);
  const crumbs = [{ name: 'Inicio', path: '/' }, { name: 'Guías de barrios', path: '/barrios' }, { name, path: guiaPath(id) }];
  let cerca: { cat: string; n: number }[] = [];
  try { cerca = db().prepare('SELECT cat, COUNT(*) n FROM places WHERE zona = ? GROUP BY cat ORDER BY n DESC').all(id) as { cat: string; n: number }[]; } catch { /* sin lugares cargados */ }
  const off = geoNow().offZones;
  const otras = ZONES.filter((x) => x.region === z.region && x.id !== id && !off.includes(x.id));
  return (
    <main className="wrap guia">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(guia ? [breadcrumbLd(crumbs), faqLd(guia.faq)] : breadcrumbLd(crumbs)) }} />
      <nav className="small" aria-label="Migas"><Link href="/barrios">Guías de barrios</Link> › {reg?.region.name} › {name}</nav>
      <section className="guia-hero" style={{ background: ZONE_ART[id].bg }}>
        <div>
          <p className="eyebrow" style={{ color: ZONE_ART[id].ink }}>{reg?.region.name} · {reg?.province.name}</p>
          <h1 className="display">Vivir en {name}</h1>
          <p className="lead">{z.blurb}</p>
        </div>
        <ZoneArt id={id} className="guia-art" />
      </section>

      <section className="guia-cols">
        <div className="card guia-txt">
          <h2 className="h2">Cómo es</h2>
          <p>{intro}</p>
          {puntos.length > 0 && <ul className="guia-list">{puntos.map((x) => <li key={x}>{x}</li>)}</ul>}
          <p className="small muted">Barrios: {z.barrios.join(', ')}.</p>
        </div>
        <div className="guia-nums">
          {m2v && <div className="card"><span className="small">m² en venta ({m2v.avisos} avisos)</span><b>{fmtC(m2v.valor, 'USD')}</b></div>}
          {alq && <div className="card"><span className="small">Alquiler por mes ({alq.avisos} avisos)</span><b>{fmtC(alq.valor, 'ARS')}</b></div>}
          {n('venta') > 0 && <div className="card"><span className="small">En venta</span><b>{n('venta')}</b></div>}
          {n('alquiler') > 0 && <div className="card"><span className="small">En alquiler</span><b>{n('alquiler')}</b></div>}
          {n('temporario') > 0 && <div className="card"><span className="small">Temporarios</span><b>{n('temporario')}</b></div>}
          {(m2v || alq) && <Link className="small" href="/precios">Comparar con otras zonas</Link>}
        </div>
      </section>

      {guia && (
        <section className="section">
          <h2 className="h2">Barrios de {name}</h2>
          <div className="guia-barrios">
            {guia.barrios.map((b) => {
              const enLista = z.barrios.some((x) => slug(x) === slug(b.name));
              const hay = (op: 'venta' | 'alquiler') => enLista && live.some((p) => p.op === op && slug(p.barrio) === slug(b.name));
              return (
                <article key={b.name} className="card">
                  <h3>{b.name}</h3>
                  <p>{b.text}</p>
                  {hay('venta') && <Link className="small" href={landingPath({ op: 'venta', zona: id, barrio: b.name })}>En venta en {b.name}</Link>}
                  {hay('alquiler') && <Link className="small" href={landingPath({ op: 'alquiler', zona: id, barrio: b.name })}>En alquiler en {b.name}</Link>}
                </article>
              );
            })}
          </div>
          <div className="guia-dos">
            <div><h2 className="h2">Para quién es</h2><p>{guia.paraQuien}</p></div>
            <div><h2 className="h2">Cómo moverse</h2><p>{guia.moverse}</p></div>
          </div>
        </section>
      )}

      {cerca.length > 0 && (
        <section className="section">
          <h2 className="h2">Qué hay cerca</h2>
          <div className="chips">
            {cerca.map((c) => { const pc = PLACE_CATS.find((x) => x.id === c.cat); return <span key={c.cat} className="chip">{c.n} {pc ? (c.n === 1 ? pc.name : pc.plural).toLowerCase() : c.cat}</span>; })}
          </div>
        </section>
      )}

      {all.length > 0 && (
        <section className="section">
          <div className="section-head"><h2 className="h2">Propiedades en {name}</h2><Link className="btn btn-line" href={`/buscar?tipo=all&zonas=${id}`}>Ver todas →</Link></div>
          <div className="grid-cards">{all.slice(0, 8).map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}</div>
        </section>
      )}

      {guia && (
        <section className="section">
          <h2 className="h2">Preguntas frecuentes sobre {name}</h2>
          <div style={{ maxWidth: 760 }}>
            {guia.faq.map((f) => (
              <details key={f.q} className="guia-faq">
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="section guia-cta">
        <Link className="btn btn-primary" href={landingPath({ op: 'venta', zona: id })}>Comprar en {name}</Link>
        <Link className="btn btn-line" href={landingPath({ op: 'alquiler', zona: id })}>Alquilar en {name}</Link>
        <Link className="btn btn-line" href="/busca-tu-casa">¿No sabés qué zona? Buscá tu casa</Link>
      </section>

      {otras.length > 0 && (
        <section className="section">
          <h2 className="h2">Otras zonas de {reg?.region.name}</h2>
          <div className="chips">{otras.map((x) => <Link key={x.id} className="chip" href={guiaPath(x.id)}>{zoneSeoName(x.id)}</Link>)}</div>
        </section>
      )}
    </main>
  );
}
