import Link from 'next/link';
import { ZONES, demosFor, avgM2, fmtC, freshDays, zoneById } from '@/lib/data';
import { regionBySlug } from '@/lib/geo';
import { ZONE_SEO } from '@/lib/seo';
import { ZoneArt } from '@/components/ZoneArt';
import { ZONE_ART } from '@/lib/zone-art';
import { PropertyCard } from '@/components/PropertyCard';
import { PLACE_CATS } from '@/lib/places-cats';
import { db, getSetting } from '@/lib/server/db';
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
  const n = (op: string) => all.filter((p) => p.op === op).length;
  const m2v = avgM2('venta', id);
  const m2a = avgM2('alquiler', id);
  let cerca: { cat: string; n: number }[] = [];
  try { cerca = db().prepare('SELECT cat, COUNT(*) n FROM places WHERE zona = ? GROUP BY cat ORDER BY n DESC').all(id) as { cat: string; n: number }[]; } catch { /* sin lugares cargados */ }
  const otras = ZONES.filter((x) => x.region === z.region && x.id !== id);
  return (
    <main className="wrap guia">
      <nav className="small" aria-label="Migas"><Link href="/barrios">Guías de barrios</Link> › {reg?.region.name} › {z.name}</nav>
      <section className="guia-hero" style={{ background: ZONE_ART[id].bg }}>
        <div>
          <p className="eyebrow" style={{ color: ZONE_ART[id].ink }}>{reg?.region.name} · {reg?.province.name}</p>
          <h1 className="display">Vivir en {z.name}</h1>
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
          {m2v > 0 && <div className="card"><span className="small">m² en venta</span><b>USD {Math.round(m2v).toLocaleString('es-AR')}</b></div>}
          {m2a > 0 && <div className="card"><span className="small">m² en alquiler</span><b>{fmtC(Math.round(m2a), 'ARS')}/mes</b></div>}
          <div className="card"><span className="small">En venta</span><b>{n('venta')}</b></div>
          <div className="card"><span className="small">En alquiler</span><b>{n('alquiler')}</b></div>
          {n('temporario') > 0 && <div className="card"><span className="small">Temporarios</span><b>{n('temporario')}</b></div>}
        </div>
      </section>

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
          <div className="section-head"><h2 className="h2">Propiedades en {z.name}</h2><Link className="btn btn-line" href={`/buscar?tipo=all&zonas=${id}`}>Ver todas →</Link></div>
          <div className="grid-cards">{all.slice(0, 8).map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}</div>
        </section>
      )}

      <section className="section guia-cta">
        <Link className="btn btn-primary" href={`/buscar?zonas=${id}`}>Comprar en {z.name}</Link>
        <Link className="btn btn-line" href={`/buscar?op=alquiler&zonas=${id}`}>Alquilar en {z.name}</Link>
        <Link className="btn btn-line" href="/busca-tu-casa">¿No sabés qué zona? Buscá tu casa</Link>
      </section>

      {otras.length > 0 && (
        <section className="section">
          <h2 className="h2">Otras zonas de {reg?.region.name}</h2>
          <div className="chips">{otras.map((x) => <Link key={x.id} className="chip" href={`/barrios/${x.id}`}>{x.name}</Link>)}</div>
        </section>
      )}
    </main>
  );
}
