// SEO: direcciones lindas por operación, tipo, zona y barrio (como buscan las personas en Google),
// textos de cada zona y datos estructurados (schema.org) para que Google entienda cada página.
import { TIPOS, tipoDef } from './tipos';
import { ZONES, fmtC, native, propSlug, propTitle, zoneName } from './data';
import type { Op, Prop, Tipo, Zone, ZoneId } from './types';

export const SITE_URL = (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');
export const abs = (path: string) => SITE_URL + (path.startsWith('/') ? path : '/' + path);

/**
 * Íconos de la pestaña. Van escritos acá (y no solo como archivo en app/) porque los layouts que
 * definen su propio ícono de iPhone pisaban el favicon y la pestaña quedaba sin logo.
 */
// El favicon.ico (16, 32 y 48 px) lo agrega Next solo desde app/favicon.ico.
export const TAB_ICONS = [{ url: '/brand/favicon.svg', type: 'image/svg+xml', sizes: 'any' }];

/** Logo cuadrado que se ve al compartir un link general del sitio (WhatsApp, Facebook, X…). */
export const OG_LOGO = { url: '/brand/compartir.png', width: 1200, height: 1200, alt: 'inmoya · Tu lugar, ya.' };

export const slug = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/º/g, 'o').replace(/ª/g, 'a').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/** Lo que la gente escribe en Google: "venta" y "alquiler". */
export const OPS: { id: Op; slug: string; label: string; verbo: string }[] = [
  { id: 'venta', slug: 'venta', label: 'en venta', verbo: 'Comprar' },
  { id: 'alquiler', slug: 'alquiler', label: 'en alquiler', verbo: 'Alquilar' },
  { id: 'temporario', slug: 'temporario', label: 'en alquiler temporario', verbo: 'Temporarios' },
];
export const opDef = (op: Op) => OPS.find((o) => o.id === op)!;

/** Nombre de cada zona para títulos (el nombre completo que se busca en Google) y su dirección. */
export const ZONE_SEO: Record<ZoneId, { slug: string; name: string; text: string }> = {
  ciudad: {
    slug: 'ciudad-de-mendoza',
    name: 'Ciudad de Mendoza',
    text: 'La Ciudad de Mendoza es el centro de todo: el Parque General San Martín, la calle Arístides Villanueva, el Barrio Cívico y las secciones residenciales con veredas arboladas. Predominan los departamentos y es la zona más cómoda para moverse a pie o en transporte público.',
  },
  gc: {
    slug: 'godoy-cruz',
    name: 'Godoy Cruz',
    text: 'Godoy Cruz está pegado a la Ciudad, hacia el sur. Combina barrios de casas bajas como Bombal y Villa Hipódromo con zonas más nuevas cerca de Palmares, y tiene salida rápida al centro, al Acceso Sur y a Luján.',
  },
  guay: {
    slug: 'guaymallen',
    name: 'Guaymallén',
    text: 'Guaymallén queda al este de la Ciudad, cruzando el Canal Cacique Guaymallén. Es uno de los departamentos más poblados del Gran Mendoza, con barrios como Dorrego, Villa Nueva, San José y Bermejo, mucho comercio de cercanía y precios que suelen ser más accesibles.',
  },
  lasheras: {
    slug: 'las-heras',
    name: 'Las Heras',
    text: 'Las Heras se extiende al norte de la Ciudad hasta el piedemonte. El Challao y la zona alta tienen vistas al cerro y aire de montaña; Panquehua y El Plumerillo están cerca del aeropuerto y de los accesos.',
  },
  maipu: {
    slug: 'maipu',
    name: 'Maipú',
    text: 'Maipú es tierra de viñedos, olivares y bodegas, al sudeste de la Ciudad. Tiene un centro con vida propia, barrios tranquilos como Russell y Coquimbito, y lotes más grandes para quien busca espacio.',
  },
  chacras: {
    slug: 'chacras-de-coria',
    name: 'Chacras de Coria',
    text: 'Chacras de Coria, en Luján de Cuyo, es sinónimo de arboleda, calles tranquilas y casas quinta. Tiene una plaza con ferias y restaurantes, y está a pocos minutos de Godoy Cruz y de la Ciudad.',
  },
  lujan: {
    slug: 'lujan-de-cuyo',
    name: 'Luján de Cuyo',
    text: 'Luján de Cuyo mira a la cordillera de frente. Vistalba, Mayor Drummond, Carrodilla y Perdriel combinan barrios privados, casas con terreno amplio y fincas entre viñedos.',
  },
  nvacba: { slug: 'nueva-cordoba', name: 'Nueva Córdoba', text: 'Nueva Córdoba es el barrio de los estudiantes y de los parques: el Sarmiento, el Paseo del Buen Pastor y edificios con departamentos chicos cerca de todo.' },
  cerro: { slug: 'cerro-de-las-rosas', name: 'Cerro de las Rosas', text: 'Cerro de las Rosas, en el noroeste de Córdoba, tiene casas con jardín, calles arboladas y la avenida Rafael Núñez con comercios y restaurantes.' },
  brc: { slug: 'bariloche-centro', name: 'Bariloche Centro', text: 'El centro de San Carlos de Bariloche, frente al lago Nahuel Huapi: el Centro Cívico, la calle Mitre y barrios como Melipal sobre la avenida Bustillo.' },
  llao: { slug: 'llao-llao', name: 'Llao Llao', text: 'Llao Llao, sobre el kilómetro 25 de la avenida Bustillo, es bosque, lagos y montaña: casas grandes y cabañas para escapadas.' },
};
export const zoneSeoName = (id: ZoneId) => ZONE_SEO[id]?.name ?? zoneName(id);
export const zoneBySlug = (s: string): Zone | undefined => ZONES.find((z) => ZONE_SEO[z.id]?.slug === s);

/** Tipos en plural para la dirección: /venta/casas, /alquiler/departamentos... */
export const tipoSlug = (t: Tipo) => slug(tipoDef(t).plural);
export const tipoBySlug = (s: string) => TIPOS.find((t) => tipoSlug(t.id) === s);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Landing {
  op: Op;
  tipo?: Tipo;
  zona?: ZoneId;
  barrio?: string;
  dorms?: number;
}

/** Dirección de una página de búsqueda indexable. Orden: operación / tipo / zona / barrio o dormitorios. */
export function landingPath(l: Landing) {
  const parts = [opDef(l.op).slug];
  if (l.tipo) parts.push(tipoSlug(l.tipo));
  if (l.zona) parts.push(ZONE_SEO[l.zona].slug);
  if (l.zona && l.barrio) parts.push(slug(l.barrio));
  else if (l.dorms) parts.push(`${l.dorms}-dormitorios`);
  return '/' + parts.join('/');
}

/** Dirección de la guía de una zona: /barrios/godoy-cruz. */
export const guiaPath = (id: ZoneId) => `/barrios/${ZONE_SEO[id].slug}`;

/** "Bº Bombal, Godoy Cruz", sin repetir cuando el barrio y la zona se llaman igual (Chacras de Coria). */
export const lugar = (barrio: string | undefined, zona: ZoneId) => {
  const z = zoneSeoName(zona);
  return barrio && slug(barrio) !== slug(z) ? `${barrio}, ${z}` : z;
};
/** Suma "Mendoza" al final si todavía no está: es como lo busca la gente de otras provincias. */
export const conMendoza = (s: string) => (/mendoza$/i.test(s) ? s : `${s}, Mendoza`);

/** Título de una propiedad para Google: siempre qué es, operación y lugar, sin las mayúsculas ni el nombre de la inmobiliaria del aviso. */
export function propSeoTitle(p: Prop) {
  const sinM2 = tipoDef(p.tipo).group === 'vivienda' && !p.dorms && p.m2 < 12;
  const que = sinM2 ? tipoDef(p.tipo).name : propTitle(p);
  // En temporarios la gente busca la casa por su nombre ("Casa Aranda").
  const nombre = p.op === 'temporario' ? (p.title ?? '').split(/\s*[|—,]\s*/)[0].trim() : '';
  const base = `${que} ${opDef(p.op).label} en ${lugar(p.barrio, p.zona)}`;
  return nombre && nombre.length <= 40 ? `${nombre}: ${base.charAt(0).toLowerCase() + base.slice(1)}` : base;
}

/** Interpreta /venta/casas/godoy-cruz/palmares (cada parte es opcional salvo la operación). */
export function parseLanding(op: Op, segs: string[], barriosDe: (z: ZoneId) => string[] = () => []): Landing | null {
  const l: Landing = { op };
  let i = 0;
  const t = segs[i] && tipoBySlug(segs[i]);
  if (t) {
    l.tipo = t.id;
    i++;
  }
  const z = segs[i] && zoneBySlug(segs[i]);
  if (z) {
    l.zona = z.id;
    i++;
  }
  const last = segs[i];
  if (last) {
    const d = /^([1-5])-dormitorios?$/.exec(last);
    if (d && l.tipo && tipoDef(l.tipo).rooms) l.dorms = Number(d[1]);
    else if (l.zona) {
      // Además de los barrios de la lista, valen los que cargaron las inmobiliarias (por ejemplo Rincón de Chacras).
      const b = [...ZONES.find((x) => x.id === l.zona)!.barrios, ...barriosDe(l.zona)].find((x) => slug(x) === last);
      if (!b) return null;
      l.barrio = b;
    } else return null;
    i++;
  }
  return i === segs.length ? l : null;
}

export const matches = (p: Prop, l: Landing) =>
  p.op === l.op && (!l.tipo || p.tipo === l.tipo) && (!l.zona || p.zona === l.zona) && (!l.barrio || p.barrio === l.barrio) && (!l.dorms || (l.dorms >= 4 ? p.dorms >= 4 : p.dorms === l.dorms));

/** "Casas en venta en Godoy Cruz" / "Departamentos de 2 dormitorios en alquiler en Ciudad de Mendoza". */
export function landingTitle(l: Landing) {
  const que = l.tipo ? cap(tipoDef(l.tipo).plural) : 'Propiedades';
  const dorm = l.dorms ? ` de ${l.dorms}${l.dorms >= 4 ? ' o más' : ''} dormitorio${l.dorms > 1 ? 's' : ''}` : '';
  // Sin zona decimos "Mendoza" a secas: es lo que escribe la gente, sobre todo la que busca desde otra provincia o del exterior.
  const donde = l.zona ? lugar(l.barrio, l.zona) : 'Mendoza';
  return `${que}${dorm} ${opDef(l.op).label} en ${donde}`;
}

/** Link equivalente en el buscador (con todos los filtros). */
export function landingSearchHref(l: Landing) {
  const q = new URLSearchParams();
  if (l.op !== 'venta') q.set('op', l.op);
  if (l.tipo) q.set('tipo', l.tipo);
  if (l.zona) q.set('zonas', l.zona);
  if (l.barrio) q.set('barrio', l.barrio);
  if (l.dorms) q.set('dorm', String(l.dorms));
  const s = q.toString();
  return '/buscar' + (s ? '?' + s : '');
}

/** Tipos principales: van siempre en los links de búsquedas relacionadas. */
export const MAIN_TIPOS: Tipo[] = ['Casa', 'Depto', 'PH', 'Terreno'];

// ---------- Datos estructurados (schema.org) ----------

type Json = Record<string, unknown>;

/** Redes de inmoya (se cargan en Super admin > SEO) para que Google sepa que esas cuentas son nuestras. */
export const orgLd = (sameAs: string[] = []): Json => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': abs('/#org'),
      name: 'inmoya',
      url: abs('/'),
      logo: abs('/icons/app-512.png'),
      description: 'Portal inmobiliario de Gran Mendoza: todas las inmobiliarias en un solo lugar, cada propiedad una sola vez.',
      email: 'hola@inmoya.com.ar',
      areaServed: { '@type': 'AdministrativeArea', name: 'Mendoza, Argentina' },
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      '@type': 'WebSite',
      '@id': abs('/#web'),
      url: abs('/'),
      name: 'inmoya',
      inLanguage: 'es-AR',
      publisher: { '@id': abs('/#org') },
      potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: abs('/buscar?q={q}') }, 'query-input': 'required name=q' },
    },
  ],
});

export const breadcrumbLd = (items: { name: string; path: string }[]): Json => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
});

const SCHEMA_TYPE: Partial<Record<Tipo, string>> = { Casa: 'SingleFamilyResidence', Quinta: 'SingleFamilyResidence', Depto: 'Apartment', PH: 'Apartment', Oficina: 'Place', Local: 'Place' };

export function propImages(p: Prop) {
  return (p.photos ?? []).slice(0, 8).map((u) => (u.startsWith('http') ? u : abs(u)));
}

export function propLd(p: Prop): Json {
  const t = tipoDef(p.tipo);
  const url = abs(`/propiedad/${propSlug(p)}`);
  const imgs = propImages(p);
  const place: Json = {
    '@type': SCHEMA_TYPE[p.tipo] ?? (t.group === 'terreno' || t.group === 'campo' ? 'Landform' : 'Place'),
    name: propTitle(p),
    address: {
      '@type': 'PostalAddress',
      ...(p.calle ? { streetAddress: p.calle } : {}),
      addressLocality: `${p.barrio}, ${zoneSeoName(p.zona)}`,
      addressRegion: 'Mendoza',
      addressCountry: 'AR',
    },
    ...(p.lat && p.lon ? { geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon } } : {}),
    ...(t.rooms ? { numberOfRooms: p.amb, numberOfBedrooms: p.dorms, numberOfBathroomsTotal: p.baths } : {}),
    ...(p.m2 > 1 ? { floorSize: { '@type': 'QuantitativeValue', value: p.m2, unitCode: 'MTK' } } : {}),
    ...(p.pets ? { petsAllowed: true } : {}),
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'RealEstateListing',
    name: `${p.title || propTitle(p)} ${opDef(p.op).label} en ${p.barrio}, ${zoneSeoName(p.zona)}`,
    url,
    ...(p.description ? { description: p.description.slice(0, 500) } : {}),
    ...(imgs.length ? { image: imgs } : {}),
    datePosted: new Date(Date.now() - p.days * 864e5).toISOString().slice(0, 10),
    about: place,
    offers: {
      '@type': 'Offer',
      price: Math.round(p.price),
      priceCurrency: native(p),
      businessFunction: p.op === 'venta' ? 'http://purl.org/goodrelations/v1#Sell' : 'http://purl.org/goodrelations/v1#LeaseOut',
      availability: 'https://schema.org/InStock',
      url,
      ...(p.business ? { seller: { '@type': 'RealEstateAgent', name: p.business.name, url: abs(`/inmobiliaria/${p.business.slug}`) } } : {}),
    },
  };
}

export const itemListLd = (props: Prop[]): Json => ({
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  numberOfItems: props.length,
  itemListElement: props.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/propiedad/${propSlug(p)}`), name: `${propTitle(p)} · ${fmtC(p.price, native(p))}` })),
});

export const faqLd = (items: { q: string; a: string }[]): Json => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } })),
});

/** Para meter JSON-LD en la página sin romper el HTML. */
export const ldJson = (x: Json | Json[]) => JSON.stringify(x).replace(/</g, '\\u003c');

/** Las propiedades de ejemplo (ids menores a 10000) no se indexan: Google solo ve avisos reales. */
export const isRealProp = (p: Prop) => p.id >= 10000;
