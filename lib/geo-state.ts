import { COUNTRIES } from './geo';
import { ZONES } from './data';

// Qué se ve en el sitio: cada región, zona y barrio puede estar activa, en "Próximamente" o apagada.
// Lo que no se tocó usa lo de fábrica (regiones con live: true activas; zonas y barrios activos).
// Claves: 'r:gran-cordoba', 'z:chacras', 'b:chacras|Chacras de Coria'.
export type GeoState = 'activa' | 'pronto' | 'apagada';
export type GeoMap = Partial<Record<string, GeoState>>;
export type GeoView = { offZones: string[]; offBarrios: string[]; regions: { slug: string; name: string }[] };

export const GEO_LABEL: Record<GeoState, string> = { activa: 'Activa', pronto: 'Próximamente', apagada: 'Apagada' };

export function regionState(m: GeoMap, slug: string): GeoState {
  const o = m['r:' + slug];
  if (o) return o;
  for (const c of COUNTRIES) for (const p of c.provinces) for (const r of p.regions) if (r.slug === slug) return r.live ? 'activa' : 'pronto';
  return 'apagada';
}
export const zoneState = (m: GeoMap, id: string): GeoState => m['z:' + id] ?? 'activa';
export const barrioState = (m: GeoMap, zona: string, b: string): GeoState => m[`b:${zona}|${b}`] ?? 'activa';

/** Lo que necesitan las pantallas del navegador para esconder lo apagado. */
export function geoView(m: GeoMap): GeoView {
  const offZones = ZONES.filter((z) => regionState(m, z.region) !== 'activa' || zoneState(m, z.id) !== 'activa').map((z) => z.id as string);
  const offBarrios = ZONES.flatMap((z) => z.barrios.filter((b) => barrioState(m, z.id, b) !== 'activa').map((b) => `${z.id}|${b}`));
  const regions = COUNTRIES.flatMap((c) => c.provinces.flatMap((p) => p.regions.filter((r) => regionState(m, r.slug) === 'activa').map((r) => ({ slug: r.slug, name: r.name }))));
  return { offZones, offBarrios, regions };
}

/** ¿Se muestra esta propiedad? (zona y barrio prendidos, en una región activa) */
export const geoShows = (v: GeoView, p: { zona: string; barrio?: string }) => !v.offZones.includes(p.zona) && !(p.barrio && v.offBarrios.includes(`${p.zona}|${p.barrio}`));
