import { tipoDef } from './tipos';
import type { Currency, Op, Prop, Zone, ZoneId } from './types';
import { RAW_PROPS } from './props-data';
import { EXTRA_PROPS } from './props-extra';
import { OTRAS_PROPS } from './props-otras';
import { regionBySlug } from './geo';

/** Dólar de referencia para mostrar precios en las dos monedas. Después lo tomamos de una cotización diaria. */
export const DOLAR = 1450;

export const ZONES: Zone[] = [
  { region: 'gran-mendoza', id: 'ciudad', name: 'Ciudad', x: 300, y: 175, barrios: ['3ª Sección', '4ª Sección', '5ª Sección', '6ª Sección', 'Barrio Cívico'], blurb: 'Parque, Arístides y todo a mano.' },
  { region: 'gran-mendoza', id: 'gc', name: 'Godoy Cruz', x: 280, y: 278, barrios: ['Bº Bombal', 'Centro de Godoy Cruz', 'Villa Hipódromo', 'Palmares', 'Trapiche'], blurb: 'Barrios de casas bajas y Palmares.' },
  { region: 'gran-mendoza', id: 'guay', name: 'Guaymallén', x: 445, y: 185, barrios: ['Dorrego', 'Villa Nueva', 'San José', 'Bermejo'], blurb: 'Mercado, ferias y buen precio.' },
  { region: 'gran-mendoza', id: 'lasheras', name: 'Las Heras', x: 290, y: 70, barrios: ['El Challao', 'El Plumerillo', 'Bº Dalvian', 'Panquehua'], blurb: 'Piedemonte y vistas al cerro.' },
  { region: 'gran-mendoza', id: 'maipu', name: 'Maipú', x: 450, y: 318, barrios: ['Russell', 'Ciudad de Maipú', 'Coquimbito', 'Luzuriaga'], blurb: 'Viñedos, bodegas y lotes grandes.' },
  { region: 'gran-mendoza', id: 'chacras', name: 'Chacras', x: 170, y: 345, barrios: ['Chacras de Coria'], blurb: 'Arboleda, casas quinta y calma.' },
  { region: 'gran-mendoza', id: 'lujan', name: 'Luján', x: 320, y: 385, barrios: ['Vistalba', 'Mayor Drummond', 'Carrodilla', 'Perdriel'], blurb: 'Cordillera de frente y aire libre.' },
  // Otras regiones (por ahora con propiedades de ejemplo para mostrar el multi-región).
  { region: 'gran-cordoba', id: 'nvacba', name: 'Nueva Córdoba', x: 360, y: 240, barrios: ['Nueva Córdoba', 'Güemes', 'Centro'], blurb: 'Estudiantes, parques y vida de ciudad.' },
  { region: 'gran-cordoba', id: 'cerro', name: 'Cerro de las Rosas', x: 250, y: 150, barrios: ['Cerro de las Rosas', 'Urca', 'Villa Belgrano'], blurb: 'Casas con jardín y calles arboladas.' },
  { region: 'bariloche', id: 'brc', name: 'Bariloche Centro', x: 380, y: 230, barrios: ['Centro', 'Melipal', 'Barrio Belgrano'], blurb: 'Lago, chocolate y todo a mano.' },
  { region: 'bariloche', id: 'llao', name: 'Llao Llao', x: 210, y: 170, barrios: ['Llao Llao', 'Colonia Suiza', 'Kilómetro 18'], blurb: 'Bosque, lagos y montaña.' },
];

export const zoneById = (id: ZoneId) => ZONES.find((z) => z.id === id)!;
export const zoneName = (id: ZoneId) => zoneById(id).name;
/** Zonas de una región (Gran Mendoza si no se dice cuál). */
// Zonas y barrios apagados desde el super admin (Regiones > Qué se ve en el sitio). Lo fija el server o el buscador.
let HIDE: { z: string[]; b: string[] } = { z: [], b: [] };
export const setGeoHide = (z: string[], b: string[]) => {
  HIDE = { z, b };
};
export const geoHidden = (p: { zona: string; barrio?: string }) => HIDE.z.includes(p.zona) || (!!p.barrio && HIDE.b.includes(p.zona + '|' + p.barrio));
export const barrioOn = (zona: string, b: string) => !HIDE.b.includes(zona + '|' + b);
export const zonesOf = (region = 'gran-mendoza') => ZONES.filter((z) => z.region === region && !HIDE.z.includes(z.id));

/** Links externos de ejemplo. En producción los carga cada inmobiliaria desde su panel. */
const SAMPLE_MEDIA: Record<number, Pick<Prop, 'media' | 'instagram'>> = {
  2: { media: [{ url: 'https://www.youtube.com/watch?v=EJEMPLO01', title: 'Recorrido en video' }], instagram: 'https://www.instagram.com/p/EJEMPLO/' },
  19: { media: [{ url: 'https://my.matterport.com/show/?m=EJEMPLO', title: 'Recorrido 360°' }] },
  47: { media: [{ url: 'https://www.instagram.com/reel/EJEMPLO/', title: 'Reel de la casa' }, { url: 'https://www.youtube.com/watch?v=EJEMPLO02', title: 'Video con drone' }] },
  56: { media: [{ url: 'https://vimeo.com/000000000', title: 'Video de la propiedad' }], instagram: 'https://www.instagram.com/p/EJEMPLO2/' },
};

const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

const base = [...RAW_PROPS, ...EXTRA_PROPS, ...OTRAS_PROPS].map((p) => {
  const z = zoneById(p.zona);
  const a = (p.id * 2.399) % 6.283;
  const d = 14 + ((p.id * 7) % 30);
  return {
    ...p,
    country: regionBySlug(z.region)?.country.code ?? 'ar',
    province: regionBySlug(z.region)?.province.slug ?? 'mendoza',
    region: z.region,
    src: p.inmos.length,
    x: Math.round(z.x + Math.cos(a) * d),
    y: Math.round(z.y + Math.sin(a) * d),
  };
});

const home = (p: { tipo: Prop['tipo']; op?: Op }) => tipoDef(p.tipo).group === 'vivienda' && p.op !== 'temporario';
/** Menos que esto en una vivienda es un dato sin cargar o mal cargado. */
export const MIN_M2 = 12;
export const avgM2 = (op: Op, zona: ZoneId) => {
  const xs = base.filter((p) => p.op === op && p.zona === zona && home(p) && p.m2 > 0);
  return xs.length ? xs.reduce((s, p) => s + p.price / p.m2, 0) / xs.length : 0;
};

export const avgM2Barrio = (op: Op, barrio: string) => {
  const xs = base.filter((p) => p.op === op && p.barrio === barrio && home(p) && p.m2 > 0);
  return xs.length ? xs.reduce((s, p) => s + p.price / p.m2, 0) / xs.length : 0;
};

export const PROPS: Prop[] = base.map((p) => {
  const ratio = home(p) && p.m2 ? p.price / p.m2 / avgM2(p.op, p.zona) : 1;
  return {
    ...p,
    sch: Math.round((0.45 + hash(p.id) * 0.5) * 100) / 100,
    park: Math.round((0.45 + hash(p.id + 99) * 0.5) * 100) / 100,
    pi: Math.max(0, Math.min(1, 0.5 + (1 - ratio) * 1.2)),
    media: SAMPLE_MEDIA[p.id]?.media ?? [],
    instagram: SAMPLE_MEDIA[p.id]?.instagram,
  };
});

/** Propiedades reales cargadas por negocios. En el navegador las llena lib/live.ts al pedirlas al server. */
export const LIVE: Prop[] = [];
/** Las de ejemplo solo rellenan: si una zona ya tiene un aviso real en esa operación, ahí no se muestran más. */
export const demosFor = (real: Pick<Prop, 'zona' | 'op'>[]): Prop[] => {
  const has = new Set(real.map((p) => p.zona + p.op));
  return PROPS.filter((p) => !has.has(p.zona + p.op));
};
export const allProps = (): Prop[] => {
  const all = LIVE.length ? [...LIVE, ...demosFor(LIVE)] : PROPS;
  return HIDE.z.length || HIDE.b.length ? all.filter((p) => !geoHidden(p)) : all;
};

export const propById = (id: number) => LIVE.find((p) => p.id === id) ?? PROPS.find((p) => p.id === id);

/** Venta en dólares; alquiler y temporario en pesos. */
export const native = (p: { op: Op }): Currency => (p.op === 'venta' ? 'USD' : 'ARS');

export const conv = (v: number, from: Currency, to: Currency, rate = DOLAR) =>
  from === to ? v : to === 'USD' ? v / rate : v * rate;

export const fmtC = (v: number, cur: Currency) =>
  (cur === 'USD' ? 'USD ' : '$ ') + Math.round(v).toLocaleString('es-AR');

export const shortC = (v: number, cur: Currency) => {
  const r = Math.round(v);
  const t = r >= 1_000_000 ? (Math.round(r / 100_000) / 10).toLocaleString('es-AR') + ' M' : r >= 1000 ? Math.round(r / 1000) + ' mil' : String(r);
  return (cur === 'USD' ? 'USD ' : '$ ') + t;
};

export const tipoLargo = (t: Prop['tipo']) => tipoDef(t).name;

export const propTitle = (p: Prop) => {
  const t = tipoDef(p.tipo);
  if (t.rooms && p.dorms) return `${t.name} de ${p.dorms} ${p.dorms > 1 ? 'dormitorios' : 'dormitorio'}`;
  if (t.group === 'campo' && p.attrs?.ha) return `${t.name} de ${Number(p.attrs.ha).toLocaleString('es-AR')} ha`;
  if (p.tipo === 'Fondo' && p.attrs?.rubro) return `Fondo de comercio: ${String(p.attrs.rubro).toLowerCase()}`;
  const m = (t.group === 'terreno' ? p.m2t : p.m2) ?? 0;
  return m ? `${t.name} de ${m.toLocaleString('es-AR')} m²` : t.name;
};

export const propSlug = (p: Prop) =>
  `${p.id}-${propTitle(p)}-${p.barrio}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/** Días para ordenar por "más nuevas": cuenta desde el último refresh si lo hubo. */
export const freshDays = (p: { days: number; fresh?: number }) => Math.min(p.days, p.fresh ?? p.days);
export const freshLabel = (p: { days: number; fresh?: number }) =>
  p.fresh != null && p.fresh < p.days ? (p.fresh === 0 ? 'Actualizada hoy' : p.fresh === 1 ? 'Actualizada ayer' : `Actualizada hace ${p.fresh} días`) : daysLabel(p.days);
export const daysLabel = (d: number) => (d === 1 ? 'Publicada ayer' : d === 0 ? 'Publicada hoy' : `Hace ${d} días`);

/** Precio por m² contra el promedio de la zona. Da null si falta un dato o si el resultado es absurdo (superficie o precio mal cargados). */
export const m2Ratio = (p: Pick<Prop, 'tipo' | 'op' | 'zona' | 'price' | 'm2'>) => {
  const avg = avgM2(p.op, p.zona);
  if (!home(p) || !(p.m2 >= MIN_M2) || !(p.price > 0) || !avg) return null;
  const ratio = p.price / p.m2 / avg;
  return ratio >= 0.25 && ratio <= 4 ? ratio : null;
};

export const m2Compare = (p: Prop) => {
  const ratio = m2Ratio(p);
  if (ratio == null) return null;
  const pct = Math.round(Math.abs(1 - ratio) * 100);
  const zn = zoneName(p.zona);
  if (ratio <= 0.97) return { tone: 'good' as const, pct, text: `${pct} % debajo del promedio de ${zn}` };
  if (ratio >= 1.03) return { tone: 'high' as const, pct, text: `${pct} % arriba del promedio de ${zn}` };
  return { tone: 'even' as const, pct, text: `en el promedio de ${zn}` };
};

export const countByZone = (op: Op, list: Prop[] = PROPS) =>
  Object.fromEntries(ZONES.map((z) => [z.id, list.filter((p) => p.op === op && p.zona === z.id).length])) as Record<ZoneId, number>;
