// Modelo geográfico multizona: país > provincia > región > zona > barrio.
// Para sumar una región nueva: se agrega acá (live: true), se cargan sus zonas en ZONES
// con su ilustración en zone-art.ts, y las propiedades llevan el slug de la región.

export interface Country {
  code: string; // ISO 3166-1 alfa-2 en minúscula, usado en la URL
  name: string;
  currency: string; // moneda local
  usdCommon: boolean; // si se publica habitualmente en dólares
  locale: string;
  provinces: Province[];
}
export interface Province {
  slug: string;
  name: string;
  regions: Region[];
}
export interface Region {
  slug: string;
  name: string;
  live: boolean;
  tagline?: string;
}

export const COUNTRIES: Country[] = [
  {
    code: 'ar',
    name: 'Argentina',
    currency: 'ARS',
    usdCommon: true,
    locale: 'es-AR',
    provinces: [
      {
        slug: 'mendoza',
        name: 'Mendoza',
        regions: [
          { slug: 'gran-mendoza', name: 'Gran Mendoza', live: true, tagline: 'Ciudad, Godoy Cruz, Guaymallén, Las Heras, Maipú, Chacras y Luján' },
          { slug: 'valle-de-uco', name: 'Valle de Uco', live: false },
          { slug: 'san-rafael', name: 'San Rafael', live: false },
        ],
      },
      { slug: 'cordoba', name: 'Córdoba', regions: [{ slug: 'gran-cordoba', name: 'Gran Córdoba', live: true, tagline: 'Nueva Córdoba y Cerro de las Rosas' }] },
      { slug: 'rio-negro', name: 'Río Negro', regions: [{ slug: 'bariloche', name: 'Bariloche', live: true, tagline: 'Centro y Llao Llao' }] },
      { slug: 'san-juan', name: 'San Juan', regions: [{ slug: 'gran-san-juan', name: 'Gran San Juan', live: false }] },
      { slug: 'buenos-aires', name: 'Buenos Aires', regions: [{ slug: 'caba', name: 'CABA', live: false }, { slug: 'gba-norte', name: 'GBA Norte', live: false }] },
    ],
  },
  {
    code: 'cl',
    name: 'Chile',
    currency: 'CLP',
    usdCommon: false,
    locale: 'es-CL',
    provinces: [{ slug: 'santiago', name: 'Región Metropolitana', regions: [{ slug: 'gran-santiago', name: 'Gran Santiago', live: false }] }],
  },
  {
    code: 'uy',
    name: 'Uruguay',
    currency: 'UYU',
    usdCommon: true,
    locale: 'es-UY',
    provinces: [{ slug: 'montevideo', name: 'Montevideo', regions: [{ slug: 'montevideo', name: 'Montevideo', live: false }] }],
  },
];

export const DEFAULT_REGION = { country: 'ar', province: 'mendoza', region: 'gran-mendoza' };

export function findRegion(country: string, province: string, region: string) {
  const c = COUNTRIES.find((x) => x.code === country);
  const p = c?.provinces.find((x) => x.slug === province);
  const r = p?.regions.find((x) => x.slug === region);
  return c && p && r ? { country: c, province: p, region: r } : null;
}

/** Región de un slug (para nombres y links), buscando en todos los países. */
export function regionBySlug(slug: string) {
  for (const c of COUNTRIES) for (const p of c.provinces) for (const r of p.regions) if (r.slug === slug) return { country: c, province: p, region: r };
  return null;
}
export const regionName = (slug: string) => regionBySlug(slug)?.region.name ?? 'Gran Mendoza';
/** Regiones que ya están al aire. */
export const liveRegions = () => COUNTRIES.flatMap((c) => c.provinces.flatMap((p) => p.regions.filter((r) => r.live).map((r) => ({ country: c, province: p, region: r }))));

export const regionPath = (country: string, province: string, region: string) => `/${country}/${province}/${region}`;

export function allRegions() {
  return COUNTRIES.flatMap((c) => c.provinces.flatMap((p) => p.regions.map((r) => ({ country: c, province: p, region: r }))));
}
