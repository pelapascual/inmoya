// Página de búsqueda indexable: "Casas en venta en Godoy Cruz", "Departamentos en alquiler en Ciudad de Mendoza"...
// Se arma en el servidor con HTML completo (lo que Google lee), con avisos reales, datos del barrio y links a búsquedas cercanas.
import { regionBySlug } from '@/lib/geo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { geoShows } from '@/lib/geo-state';
import { geoNow } from '@/lib/server/geo-state';
import { ColsPicker } from '../ColsPicker';
import { PropertyCard } from '@/components/PropertyCard';
import { SortLinks } from '@/components/search/SortLinks';
import { ZONES, fmtC } from '@/lib/data';
import { TIPOS, tipoDef } from '@/lib/tipos';
import type { Op, Prop } from '@/lib/types';
import {
  MAIN_TIPOS, OG_LOGO, OPS, ZONE_SEO, breadcrumbLd, conMendoza, guiaPath, itemListLd, landingPath, landingSearchHref, landingTitle, ldJson, matches, opDef, parseLanding, slug, zoneSeoName,
  type Landing,
} from '@/lib/seo';
import { precioM2 } from '@/lib/mercado';
import { publicProps } from '@/lib/server/listings';
import { getSetting } from '@/lib/server/db';

export type LandingParams = { params: Promise<{ p?: string[] }> };

const realProps = (): Prop[] => {
  try {
    return publicProps();
  } catch {
    return [];
  }
};

/** Textos de zona que Pela puede cambiar desde el super admin > SEO. */
export const zoneText = (id: keyof typeof ZONE_SEO) => {
  let custom: Record<string, string> = {};
  try {
    custom = getSetting<Record<string, string>>('seo_zonas', {});
  } catch {}
  return (custom[id] || '').trim() || ZONE_SEO[id].text;
};

/**
 * Se indexan las páginas con avisos reales. Vacías, solo las cuatro o cinco generales de la provincia (/venta, /alquiler/casas...):
 * muchas páginas vacías y casi iguales hacen que Google desconfíe del sitio entero. Cada una entra sola cuando recibe su primer aviso.
 */
const indexable = (l: Landing, count: number) => count > 0 || (!l.zona && !l.dorms && (!l.tipo || (l.op !== 'temporario' && (l.tipo === 'Casa' || l.tipo === 'Depto'))));

/** Barrio con el mismo nombre que la zona (Chacras de Coria): es la misma búsqueda, así que para Google vale la de la zona. */
const mismaZona = (l: Landing) => !!l.barrio && slug(l.barrio) === ZONE_SEO[l.zona!].slug;

const barriosReales = (all: Prop[], zona: string) => [...new Map(all.filter((p) => p.zona === zona && p.barrio && slug(p.barrio)).map((p) => [slug(p.barrio), p.barrio])).values()];

function resolve(op: Op, segs: string[] | undefined) {
  const gv = geoNow();
  const all = realProps();
  const l = parseLanding(op, (segs ?? []).map((s) => decodeURIComponent(s).toLowerCase()), (z) => barriosReales(all, z));
  if (!l) return null;
  if (l.zona && !geoShows(gv, { zona: l.zona, barrio: l.barrio })) return null;
  const list = all.filter((p) => matches(p, l));
  return { l, all, list };
}

export async function landingMetadata(op: Op, { params }: LandingParams): Promise<Metadata> {
  const r = resolve(op, (await params).p);
  if (!r) return {};
  const { l, list } = r;
  const title = landingTitle(l);
  const n = list.length;
  const desde = n ? Math.min(...list.map((p) => p.price)) : 0;
  const cur = op === 'venta' ? 'USD' : 'ARS';
  const description = n
    ? `${n} ${n === 1 ? 'aviso' : 'avisos'} de ${title.charAt(0).toLowerCase() + title.slice(1)}, desde ${fmtC(desde, cur)}${op === 'alquiler' ? ' por mes' : op === 'temporario' ? ' por noche' : ''}. Todas las inmobiliarias en un solo lugar, cada propiedad una sola vez y el precio del m² comparado con el barrio.`
    : `${title}: mirá las propiedades de todas las inmobiliarias en un solo lugar, con el precio del m² comparado con el barrio. Creá una alerta gratis y te avisamos cuando aparezca una nueva.`;
  const path = landingPath(mismaZona(l) ? { ...l, barrio: undefined } : l);
  return {
    // En el título de Google sumamos "Mendoza" a la zona: quien busca desde Buenos Aires o desde afuera escribe "casas en venta en Chacras de Coria Mendoza".
    title: conMendoza(title) + (n ? ` (${n})` : ''),
    description,
    alternates: { canonical: path },
    robots: indexable(l, n) ? undefined : { index: false, follow: true },
    openGraph: { title: `${title} · inmoya`, description, url: path, type: 'website', siteName: 'inmoya', locale: 'es_AR', images: [OG_LOGO] },
  };
}

export async function LandingPage({ op, params }: { op: Op; params: LandingParams['params'] }) {
  const r = resolve(op, (await params).p);
  if (!r) notFound();
  const { l, all, list } = r;
  const title = landingTitle(l);
  const zone = l.zona ? ZONES.find((z) => z.id === l.zona)! : null;
  const o = opDef(op);
  const cur = op === 'venta' ? 'USD' : 'ARS';
  const n = list.length;
  const inmos = new Set(list.map((p) => p.business?.name).filter(Boolean)).size;
  const m2 = op === 'temporario' ? null : precioM2(list);
  const prices = list.map((p) => p.price).sort((a, b) => a - b);
  const count = (x: Landing) => all.filter((p) => matches(p, x)).length;

  // Migas: Inicio > Venta > Casas > Godoy Cruz > Palmares
  const crumbs: { name: string; path: string }[] = [{ name: 'Inicio', path: '/' }, { name: o.verbo, path: landingPath({ op }) }];
  if (l.tipo) crumbs.push({ name: tipoDef(l.tipo).plural.replace(/^./, (c) => c.toUpperCase()), path: landingPath({ op, tipo: l.tipo }) });
  if (l.zona) crumbs.push({ name: zoneSeoName(l.zona), path: landingPath({ op, tipo: l.tipo, zona: l.zona }) });
  if (l.barrio) crumbs.push({ name: l.barrio, path: landingPath(l) });
  if (l.dorms) crumbs.push({ name: `${l.dorms} dormitorios`, path: landingPath(l) });

  // Links a búsquedas relacionadas (lo que más ayuda a que Google recorra y entienda el sitio).
  const linkTipos = TIPOS.filter((t) => t.id !== l.tipo).map((t) => ({ l: { op, tipo: t.id, zona: l.zona }, label: t.plural.replace(/^./, (c) => c.toUpperCase()) }))
    .filter((x) => MAIN_TIPOS.includes(x.l.tipo) || count(x.l) > 0);
  const offZ = geoNow().offZones;
  const linkZonas = ZONES.filter((z) => z.id !== l.zona && !offZ.includes(z.id)).map((z) => ({ l: { op, tipo: l.tipo, zona: z.id }, label: zoneSeoName(z.id) }));
  const linkBarrios = zone ? [...new Map([...zone.barrios, ...barriosReales(all, zone.id)].map((b) => [slug(b), b])).values()].filter((b) => b !== l.barrio && slug(b) !== ZONE_SEO[zone.id].slug && geoShows(geoNow(), { zona: zone.id, barrio: b })).map((b) => ({ l: { op, tipo: l.tipo, zona: l.zona, barrio: b }, label: b })) : [];
  const linkDorms = l.tipo && tipoDef(l.tipo).rooms && !l.barrio ? [1, 2, 3, 4].filter((d) => d !== l.dorms).map((d) => ({ l: { op, tipo: l.tipo, dorms: d }, label: `${d}${d === 4 ? ' o más' : ''} dormitorio${d > 1 ? 's' : ''}` })) : [];
  const other = OPS.find((x) => x.id !== op)!;
  const otherL: Landing = { ...l, op: other.id };

  const Chips = ({ title: t, items }: { title: string; items: { l: Landing; label: string }[] }) =>
    items.length ? (
      <div style={{ marginTop: 18 }}>
        <h3 style={{ fontSize: 15, margin: '0 0 8px' }}>{t}</h3>
        <div className="chips" style={{ flexWrap: 'wrap' }}>
          {items.map((x) => {
            const c = count(x.l);
            return (
              <Link key={landingPath(x.l)} href={landingPath(x.l)} className="chip">
                {x.label}
                {c > 0 && <span className="muted"> · {c}</span>}
              </Link>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <main className="wrap" style={{ paddingTop: 20, paddingBottom: 48 }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd(crumbs)) }} />
      {n > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(itemListLd(list)) }} />}
      <nav aria-label="Migas" className="small" style={{ marginBottom: 12, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {crumbs.map((c, i) => (
          <span key={c.path + i}>
            {i < crumbs.length - 1 ? <Link href={c.path}>{c.name}</Link> : <span aria-current="page">{c.name}</span>}
            {i < crumbs.length - 1 && ' ›'}
          </span>
        ))}
      </nav>

      <header className="panel" style={{ padding: 24, borderRadius: 24 }}>
        <p className="eyebrow" style={{ margin: 0 }}>{zone ? `${zoneSeoName(zone.id)} · ${regionBySlug(zone.region)?.province.name ?? 'Mendoza'}` : 'Gran Mendoza · Mendoza'}</p>
        <h1 className="display" style={{ margin: '6px 0 10px', fontSize: 'clamp(26px, 4vw, 42px)', lineHeight: 1.1 }}>{title}</h1>
        <p style={{ margin: 0, maxWidth: 760 }}>
          {n > 0 ? (
            <>
              Hoy hay <b>{n} {n === 1 ? 'aviso' : 'avisos'}</b>
              {inmos > 0 && <> de {inmos} {inmos === 1 ? 'inmobiliaria' : 'inmobiliarias'}</>}, desde <b>{fmtC(prices[0], cur)}</b>
              {prices.length > 1 && <> hasta {fmtC(prices[prices.length - 1], cur)}</>}
              {op === 'alquiler' ? ' por mes' : op === 'temporario' ? ' por noche' : ''}.
              {m2 && <> El m² está en <b>{fmtC(m2.valor, cur)}</b> (valor del medio de {m2.avisos} avisos).</>} Cada propiedad aparece una sola vez, aunque la publiquen varias inmobiliarias.
            </>
          ) : (
            <>Todavía no hay avisos publicados para esta búsqueda. Creá una alerta gratis en el buscador y te avisamos por WhatsApp o mail apenas aparezca una.</>
          )}
        </p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <Link href={landingSearchHref(l)} className="btn btn-dark" data-track="seo-buscar">{n > 0 ? 'Filtrar en el buscador' : 'Crear una alerta'}</Link>
          <Link href={landingPath(otherL)} className="btn btn-line" style={{ maxWidth: "100%", whiteSpace: "normal", textAlign: "center" }}>{landingTitle(otherL)}</Link>
        </div>
      </header>

      {n > 0 && (
        <section className="section" aria-label="Avisos">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <SortLinks href={landingSearchHref(l)} />
            <ColsPicker />
          </div>
          <div className="grid-cards">
            {list.slice(0, 60).map((p, i) => (
              <PropertyCard key={p.id} p={p} index={i} />
            ))}
          </div>
          {n > 60 && (
            <p style={{ marginTop: 16 }}>
              <Link href={landingSearchHref(l)}>Ver los {n} avisos en el buscador</Link>
            </p>
          )}
        </section>
      )}

      {zone && (
        <section className="section" aria-label={`Vivir en ${zoneSeoName(zone.id)}`}>
          <h2 className="h2" style={{ marginBottom: 8 }}>Vivir en {l.barrio ? `${l.barrio} (${zoneSeoName(zone.id)})` : zoneSeoName(zone.id)}</h2>
          <p style={{ maxWidth: 760, marginTop: 0 }}>{zoneText(zone.id)}</p>
          <p className="muted" style={{ maxWidth: 760 }}>Barrios de {zoneSeoName(zone.id)} en inmoya: {zone.barrios.join(', ')}.</p>
          <p style={{ maxWidth: 760 }}><Link href={guiaPath(zone.id)}>Guía completa para vivir en {zoneSeoName(zone.id)}</Link></p>
        </section>
      )}

      <section className="section" aria-label="Búsquedas relacionadas">
        <h2 className="h2" style={{ marginBottom: 4 }}>Búsquedas relacionadas</h2>
        {zone && <Chips title={`Barrios de ${zoneSeoName(zone.id)}`} items={linkBarrios} />}
        <Chips title="Por dormitorios" items={linkDorms} />
        <Chips title={`Otros tipos ${o.label}${zone ? ` en ${zoneSeoName(zone.id)}` : ''}`} items={linkTipos} />
        <Chips title={`${l.tipo ? tipoDef(l.tipo).plural.replace(/^./, (c) => c.toUpperCase()) : 'Propiedades'} ${o.label} en otras zonas`} items={linkZonas} />
      </section>
    </main>
  );
}

/** Todas las páginas de búsqueda que valen la pena para el sitemap. */
export function landingSitemap(): { path: string; count: number; days: number | null }[] {
  const all = realProps();
  const out: { path: string; count: number; days: number | null }[] = [];
  const add = (l: Landing) => {
    if (mismaZona(l)) return;
    const list = all.filter((p) => matches(p, l));
    // Fecha del aviso más nuevo: a Google le sirve solo si es verdadera.
    if (indexable(l, list.length)) out.push({ path: landingPath(l), count: list.length, days: list.length ? Math.min(...list.map((p) => p.days)) : null });
  };
  for (const { id: op } of OPS) {
    add({ op });
    for (const t of TIPOS) add({ op, tipo: t.id });
    const gv = geoNow();
    for (const z of ZONES.filter((x) => !gv.offZones.includes(x.id))) {
      const barrios = [...new Map([...z.barrios, ...barriosReales(all, z.id)].map((b) => [slug(b), b])).values()].filter((x) => geoShows(gv, { zona: z.id, barrio: x }));
      add({ op, zona: z.id });
      for (const t of TIPOS) {
        add({ op, tipo: t.id, zona: z.id });
        for (const b of barrios) add({ op, tipo: t.id, zona: z.id, barrio: b });
      }
      for (const b of barrios) add({ op, zona: z.id, barrio: b });
    }
    for (const t of TIPOS.filter((x) => x.rooms)) for (const d of [1, 2, 3, 4]) add({ op, tipo: t.id, dorms: d });
  }
  return out;
}

