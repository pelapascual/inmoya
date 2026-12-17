import { fitsPeople } from './capacity';
import { ZONES, allProps, conv, freshDays, native, avgM2 } from './data';
import { km, spotsOf } from './btc-config';
import { PLACE_CATS } from './places-cats';
import { fromMap, meters } from './geo-map';
import type { Currency, Op, Prop, Tipo, ZoneId } from './types';
import { ATTRS, isTipo, tipoDef } from './tipos';
import { isFree, opFrom, tempInfo } from './temporario';
import { ORIENTS, normOrient, orientFromText, type Orient } from './orient';

export type Extra = 'cochera' | 'patio' | 'pileta' | 'parrilla' | 'pets' | 'credito' | 'priv' | 'drop';
export type Sort = 'rel' | 'cerca' | 'new' | 'asc' | 'desc' | 'm2' | 'sup' | 'baja' | 'vistas' | 'puntaje';
export const SORTS: Sort[] = ['rel', 'cerca', 'new', 'asc', 'desc', 'm2', 'sup', 'baja', 'vistas', 'puntaje'];

/** Punto desde donde medir "Más cerca mío": la ubicación del celular o una zona elegida a mano. */
export interface Origin {
  lat: number;
  lon: number;
  /** De dónde salió: 'gps' (el navegador) o el id de la zona elegida. */
  from: 'gps' | ZoneId;
}

/** Datos para ordenar que no van en la URL: el punto de partida (privado) y las vistas de los últimos 30 días. */
export interface SortCtx {
  origin?: Origin | null;
  views?: Record<number, number>;
  /** Dólar para pasar de una moneda a la otra (el del día, si lo tenemos). */
  rate?: number;
}

export { ORIENTS };

export const EXTRAS: [Extra, string][] = [
  ['cochera', 'Cochera'],
  ['patio', 'Patio'],
  ['pileta', 'Pileta'],
  ['parrilla', 'Parrilla'],
  ['pets', 'Acepta mascotas'],
  ['credito', 'Apto crédito'],
  ['priv', 'Barrio privado'],
  ['drop', 'Bajó de precio'],
];

export interface Filters {
  op: Op;
  /** Región (slug): las propiedades y zonas que se muestran. Gran Mendoza si no se dice. */
  region?: string;
  cur: Currency;
  tipo: Tipo | 'all';
  zonas: ZoneId[];
  barrio: string;
  dorm: number;
  pmin: number | null;
  pmax: number | null;
  extras: Extra[];
  /** Orientaciones aceptadas (cualquiera de ellas). Vacío = no importa. */
  orient: Orient[];
  sort: Sort;
  q: string;
  /** Qué tiene que tener cerca (a menos de 1 km): súper, escuela, opciones sin TACC, etc. */
  near: string[];
  /** Datos propios del tipo que tiene que tener (riego, perforación, trifásica, portón...). */
  ax: string[];
  /** Mínimos de datos propios: hectáreas, altura libre, frente. */
  amin: Record<string, number>;
  /** Temporarios: día de llegada ('AAAA-MM-DD'), noches y huéspedes. */
  llegada: string;
  noches: number;
  hues: number;
}

export const freshFilters = (op: Op = 'venta'): Filters => ({
  op,
  cur: op === 'venta' ? 'USD' : 'ARS',
  tipo: 'all',
  zonas: [],
  barrio: '',
  dorm: 0,
  pmin: null,
  pmax: null,
  extras: [],
  orient: [],
  sort: 'rel',
  q: '',
  near: [],
  ax: [],
  amin: {},
  llegada: '',
  noches: 0,
  hues: 0,
});

type SP = { get(k: string): string | null };

export function filtersFromParams(sp: SP): Filters {
  const op: Op = opFrom(sp.get('op'));
  const f = freshFilters(op);
  const cur = sp.get('cur');
  if (cur === 'USD' || cur === 'ARS') f.cur = cur;
  const tipo = sp.get('tipo');
  if (isTipo(tipo)) f.tipo = tipo;
  const z = sp.get('zonas');
  if (z) f.zonas = z.split(',').filter((id) => ZONES.some((x) => x.id === id)) as ZoneId[];
  const reg = sp.get('region');
  f.region = reg && ZONES.some((x) => x.region === reg) ? reg : f.zonas.length ? ZONES.find((x) => x.id === f.zonas[0])!.region : 'gran-mendoza';
  f.zonas = f.zonas.filter((id) => ZONES.find((x) => x.id === id)!.region === f.region);
  f.barrio = sp.get('barrio') ?? '';
  f.dorm = Number(sp.get('dorm') ?? 0) || 0;
  const pmin = sp.get('pmin');
  const pmax = sp.get('pmax');
  f.pmin = pmin ? Number(pmin) : null;
  f.pmax = pmax ? Number(pmax) : null;
  const ex = sp.get('ex');
  if (ex) f.extras = ex.split(',').filter(Boolean) as Extra[];
  const or = sp.get('orient');
  if (or) f.orient = [...new Set(or.split(',').map(normOrient).filter((x): x is Orient => !!x))];
  const sort = sp.get('sort') as Sort | null;
  if (sort && SORTS.includes(sort)) f.sort = sort;
  f.q = sp.get('q') ?? '';
  const ce = sp.get('cerca');
  if (ce) f.near = ce.split(',').filter((c) => PLACE_CATS.some((x) => x.id === c));
  const ax = sp.get('ax');
  if (ax) f.ax = ax.split(',').filter((k) => ATTRS.some((a) => a.k === k));
  const am = sp.get('amin');
  if (am) for (const kv of am.split(',')) {
    const [k, v] = kv.split(':');
    if (ATTRS.some((a) => a.k === k && a.type === 'num') && Number(v) > 0) f.amin[k] = Number(v);
  }
  const ll = sp.get('llegada');
  if (ll && /^\d{4}-\d\d-\d\d$/.test(ll)) f.llegada = ll;
  f.noches = Math.min(60, Number(sp.get('noches') ?? 0) || 0);
  f.hues = Math.min(30, Number(sp.get('hues') ?? 0) || 0);
  return f;
}

export function filtersToQuery(f: Partial<Filters> & { op: Op }): string {
  const p = new URLSearchParams();
  if (f.op !== 'venta') p.set('op', f.op);
  const defCur = f.op === 'venta' ? 'USD' : 'ARS';
  if (f.cur && f.cur !== defCur) p.set('cur', f.cur);
  if (f.tipo && f.tipo !== 'all') p.set('tipo', f.tipo);
  if (f.region && f.region !== 'gran-mendoza') p.set('region', f.region);
  if (f.zonas?.length) p.set('zonas', f.zonas.join(','));
  if (f.barrio) p.set('barrio', f.barrio);
  if (f.dorm) p.set('dorm', String(f.dorm));
  if (f.pmin != null) p.set('pmin', String(f.pmin));
  if (f.pmax != null) p.set('pmax', String(f.pmax));
  if (f.extras?.length) p.set('ex', f.extras.join(','));
  if (f.orient?.length) p.set('orient', f.orient.join(','));
  if (f.sort && f.sort !== 'rel') p.set('sort', f.sort);
  if (f.q) p.set('q', f.q);
  if (f.near?.length) p.set('cerca', f.near.join(','));
  if (f.ax?.length) p.set('ax', f.ax.join(','));
  const am = Object.entries(f.amin ?? {}).filter(([, v]) => v > 0);
  if (am.length) p.set('amin', am.map(([k, v]) => `${k}:${v}`).join(','));
  if (f.llegada) p.set('llegada', f.llegada);
  if (f.noches) p.set('noches', String(f.noches));
  if (f.hues) p.set('hues', String(f.hues));
  const s = p.toString();
  return s ? '?' + s : '';
}

export const displayPrice = (p: Prop, cur: Currency, rate?: number) => conv(p.price, native(p), cur, rate);

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function passes(p: Prop, f: Filters, opts: { skipZona?: boolean; skipPrice?: boolean; rate?: number } = {}) {
  if (p.op !== f.op) return false;
  if ((p.region || 'gran-mendoza') !== (f.region || 'gran-mendoza')) return false;
  // "Todos" muestra todos los tipos: casas, terrenos, fincas, locales, galpones, hoteles, cocheras...
  if (f.tipo !== 'all' && p.tipo !== f.tipo) return false;
  if (f.ax.length && !f.ax.every((k) => { const v = p.attrs?.[k]; return v === true || (typeof v === 'string' && v !== '' && v !== 'Sin derecho') || (typeof v === 'number' && v > 0); })) return false;
  for (const [k, min] of Object.entries(f.amin)) if (!(Number(p.attrs?.[k] ?? 0) >= min)) return false;
  if (!opts.skipZona && f.zonas.length && !f.zonas.includes(p.zona)) return false;
  if (f.barrio && p.barrio !== f.barrio) return false;
  if ((f.tipo === 'all' || tipoDef(f.tipo).rooms) && p.dorms < f.dorm) return false;
  const dp = displayPrice(p, f.cur, opts.rate);
  // Si el rango vino dado vuelta (por ejemplo desde un link viejo), se usa al derecho.
  const [lo, hi] = f.pmin != null && f.pmax != null && f.pmin > f.pmax ? [f.pmax, f.pmin] : [f.pmin, f.pmax];
  if (!opts.skipPrice && lo != null && dp < lo) return false;
  if (!opts.skipPrice && hi != null && dp > hi) return false;
  if (!f.extras.every((k) => Boolean(p[k]))) return false;
  if (f.orient?.length && !f.orient.includes(normOrient(p.orient) as Orient)) return false;
  if (f.near.length && !f.near.every((c) => nearKm(p, c) <= NEAR_KM)) return false;
  // "Somos X": que entren (cálculo por dormitorios, m² y baños, o huéspedes en temporarios).
  if (f.hues && !fitsPeople(p, f.hues)) return false;
  if (f.op === 'temporario') {
    const t = tempInfo(p);
    if (f.llegada && !isFree(t.busy, f.llegada, Math.max(1, f.noches || t.minNoches))) return false;
    if (f.llegada && f.noches && f.noches < t.minNoches) return false;
  }
  if (f.q) {
    const hay = norm(`${p.calle} ${p.barrio} ${p.tipo} ${tipoDef(p.tipo).name} ${String(p.attrs?.rubro ?? '')} ${String(p.attrs?.cultivo ?? '')}`);
    if (!norm(f.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Distancia (km) a lo más cercano de un rubro. Usa los lugares reales si ya se cargaron. */
export const NEAR_KM = 1;
export const nearKm = (p: Prop, cat: string) => spotsOf(cat).reduce((m, o) => Math.min(m, km(p, o)), 99);

const relevance = (p: Prop) => (p.drop ? 2 : 0) + (p.src > 1 ? 1 : 0) - freshDays(p) / 20 + (p.credito ? 0.5 : 0);

/** Coordenadas de una propiedad: las reales si se ubicó la dirección; si no, las aproximadas del dibujo (solo Gran Mendoza). */
export function propCoords(p: Prop): { lat: number; lon: number } | null {
  if (p.lat && p.lon) return { lat: p.lat, lon: p.lon };
  if ((p.region || 'gran-mendoza') === 'gran-mendoza') return fromMap(p.x, p.y);
  return null;
}

/** Distancia en km desde el punto de partida (99999 si no se puede saber: van al final). */
export function distFrom(p: Prop, o: Origin): number {
  const c = propCoords(p);
  return c ? meters(o, c) / 1000 : 99999;
}

/** Superficie para comparar: la más grande entre cubierta, terreno y hectáreas. */
export const surface = (p: Prop) => Math.max(p.m2 || 0, p.m2t || 0, Number(p.attrs?.ha ?? 0) * 10000);

export function search(f: Filters, ctx: SortCtx = {}): Prop[] {
  const list = allProps().filter((p) => passes(p, f, { rate: ctx.rate }));
  const dp = (p: Prop) => displayPrice(p, f.cur, ctx.rate);
  const m2r = (p: Prop) => (p.m2 ? p.price / p.m2 / (avgM2(p.op, p.zona) || 1) : 9);
  const sorters: Record<Sort, (a: Prop, b: Prop) => number> = {
    rel: (a, b) => relevance(b) - relevance(a),
    asc: (a, b) => dp(a) - dp(b),
    desc: (a, b) => dp(b) - dp(a),
    m2: (a, b) => m2r(a) - m2r(b),
    new: (a, b) => freshDays(a) - freshDays(b),
    // Sin punto de partida todavía (esperando el permiso), queda como relevancia.
    cerca: ctx.origin ? (a, b) => distFrom(a, ctx.origin!) - distFrom(b, ctx.origin!) : (a, b) => relevance(b) - relevance(a),
    sup: (a, b) => surface(b) - surface(a),
    // Las que más bajaron (en %) primero; las que no bajaron siguen por relevancia.
    baja: (a, b) => b.drop / (b.price + b.drop || 1) - a.drop / (a.price + a.drop || 1) || relevance(b) - relevance(a),
    vistas: (a, b) => (ctx.views?.[b.id] ?? 0) - (ctx.views?.[a.id] ?? 0) || relevance(b) - relevance(a),
    puntaje: (a, b) => (b.rating?.avg ?? 0) - (a.rating?.avg ?? 0) || (b.rating?.n ?? 0) - (a.rating?.n ?? 0) || relevance(b) - relevance(a),
  };
  return list.sort(sorters[f.sort]);
}

// ——— Lenguaje natural simple para el asistente "Moya" ———

export const ZONE_WORDS: Record<ZoneId, string[]> = {
  ciudad: ['ciudad', 'centro', 'capital', 'seccion', 'civico', 'arístides', 'aristides'],
  gc: ['godoy', 'bombal', 'palmares', 'trapiche', 'hipodromo'],
  guay: ['guaymallen', 'dorrego', 'villa nueva', 'san jose', 'bermejo'],
  lasheras: ['las heras', 'challao', 'dalvian', 'plumerillo', 'panquehua'],
  maipu: ['maipu', 'russell', 'coquimbito', 'luzuriaga'],
  chacras: ['chacras'],
  lujan: ['lujan', 'vistalba', 'drummond', 'carrodilla', 'perdriel'],
  nvacba: ['nueva cordoba', 'guemes', 'cordoba'],
  cerro: ['cerro de las rosas', 'urca', 'villa belgrano'],
  brc: ['bariloche', 'melipal'],
  llao: ['llao', 'colonia suiza'],
};

export function parseNatural(text: string, prev: Filters): { next: Filters; got: string[] } {
  const t = norm(text);
  const got: string[] = [];
  let next: Filters = { ...prev };
  if (/temporari|por (dia|noche)|escapada|vacacion|finde largo|fin de semana largo|airbnb|cabana/.test(t)) {
    next = { ...freshFilters('temporario'), region: next.region, extras: next.extras, near: next.near, tipo: next.tipo === 'Quinta' ? 'all' : next.tipo };
    got.push('temporario');
    const n = t.match(/(\d+)\s*noches?/);
    if (n) { next.noches = Math.min(60, Number(n[1])); got.push(n[1] + ' noches'); }
  } else if (/alquil|renta/.test(t)) {
    next = { ...freshFilters('alquiler'), region: next.region, extras: next.extras, near: next.near, tipo: next.tipo };
    got.push('alquiler');
  } else if (/compr|venta|vend/.test(t)) {
    next = { ...freshFilters('venta'), region: next.region, extras: next.extras, near: next.near, tipo: next.tipo };
    got.push('compra');
  }
  {
    // "somos 4", "para 5 personas", "familia de 3", "2 adultos y 2 chicos"
    const ad = t.match(/(\d+)\s*adultos?(?:\s*y\s*(\d+)\s*(?:chicos|ninos|nenes|hijos|menores))?/);
    const h = ad ? null : t.match(/(?:somos|para|familia de|grupo de)\s*(\d+)(?:\s*(?:personas|huespedes|pax|adultos))?|(\d+)\s*(?:personas|huespedes|pax)/);
    const n = ad ? Number(ad[1]) + Number(ad[2] || 0) : h ? Number(h[1] || h[2]) : 0;
    if (n > 0 && n <= 30 && !(h && /para \d+\s*(dorm|amb|auto|coch)/.test(t))) { next.hues = n; got.push(n + (n === 1 ? ' persona' : ' personas')); }
  }
  const otros: [Tipo, RegExp, string][] = [
    ['Fondo', /fondo de comercio|\bllave\b/, 'fondo de comercio'],
    ['Hangar', /hangar/, 'hangar'],
    ['Hotel', /\bhotel|hostel|hosteria|cabanas|apart ?hotel|posada/, 'hotel o cabañas'],
    ['Edificio', /edificio (en block|completo|entero)/, 'edificio en block'],
    ['Cochera', /^(?!.*\b(casa|depto|departamento|ph)\b).*\b(cochera|garage|garaje|estacionamiento)/, 'cochera'],
    ['Consultorio', /consultorio/, 'consultorio'],
    ['Bodega', /^(?!.*con bodega).*\bbodega\b(?! para guardar)/, 'bodega'],
    ['Quinta', /fin de semana|finde|\bquinta|casa de campo/, 'casa de fin de semana'],
    ['Finca', /\bfinca|vinedo|vinas?\b|olivar/, 'finca'],
    ['Estancia', /estancia|\bcampo\b/, 'estancia o campo'],
    ['Terreno', /terreno|\blote\b|\blotes\b|baldio/, 'terreno'],
    ['Galpon', /galpon|deposito|\bnave\b|bodega para guardar/, 'galpón'],
    ['Industria', /fabrica|industria|planta industrial|parque industrial/, 'fábrica'],
    ['Local', /\blocal\b|locales|comercial/, 'local'],
    ['Oficina', /oficina/, 'oficina'],
  ];
  const ot = otros.find(([k, re]) => re.test(t) && !(k === 'Quinta' && next.op === 'temporario' && !/quinta|casa de campo/.test(t)));
  if (ot) {
    next.tipo = ot[0];
    got.push(ot[2]);
  } else if (/\bcasa/.test(t)) {
    next.tipo = 'Casa';
    got.push('casa');
  } else if (/depto|departamento|monoambiente/.test(t)) {
    next.tipo = 'Depto';
    got.push('departamento');
  } else if (/\bph\b/.test(t)) {
    next.tipo = 'PH';
    got.push('PH');
  }
  const ha = t.match(/(\d+(?:[.,]\d+)?)\s*(ha\b|hect)/);
  if (ha) { next.amin = { ...next.amin, ha: Number(ha[1].replace(',', '.')) }; got.push(`${ha[1]}+ ha`); }
  const alt = t.match(/(\d+(?:[.,]\d+)?)\s*m(?:etros)?\s*de\s*altura/);
  if (alt) { next.amin = { ...next.amin, altura: Number(alt[1].replace(',', '.')) }; got.push(`${alt[1]}+ m de altura`); }
  const axW: [string, RegExp, string][] = [
    ['riego', /riego|derecho de agua/, 'con riego'], ['perfo', /perforacion|pozo de agua/, 'con perforación'],
    ['trifasica', /trifasica|trifasico/, 'trifásica'], ['porton', /porton|camion/, 'portón para camiones'],
    ['vidriera', /vidriera/, 'vidriera'], ['bodega', /con bodega/, 'con bodega'], ['playa', /playa de maniobra/, 'playa de maniobras'],
  ];
  axW.forEach(([k, re, l]) => { if (re.test(t) && !next.ax.includes(k)) { next.ax = [...next.ax, k]; got.push(l); } });
  const d = t.match(/(\d)\s*(dorm|hab|cuarto|pieza)/);
  if (d) {
    next.dorm = Math.min(4, Number(d[1]));
    got.push(d[1] + '+ dorm.');
  }
  let zs = (Object.keys(ZONE_WORDS) as ZoneId[]).filter((id) => ZONE_WORDS[id].some((w) => t.includes(w)));
  // Si nombró una zona de otra región (Córdoba, Bariloche), manda esa región.
  const reg = (id: ZoneId) => ZONES.find((x) => x.id === id)!.region;
  const otra = zs.find((id) => reg(id) !== 'gran-mendoza');
  if (otra) zs = zs.filter((id) => reg(id) === reg(otra));
  if (zs.length) {
    next.region = reg(zs[0]);
    next.zonas = zs;
    next.barrio = '';
    got.push(zs.length + (zs.length > 1 ? ' zonas' : ' zona'));
  }
  const ex: [Extra, RegExp][] = [
    ['cochera', /cochera|garage|garaje/],
    ['patio', /patio|jardin(?! de infantes| maternal)/],
    ['pileta', /pileta|piscina/],
    ['parrilla', /parrilla|asado/],
    ['pets', /mascota|perro|gato/],
    ['credito', /credito|hipotec/],
    ['priv', /privado|cerrado|country/],
  ];
  // "orientación norte", "que dé al norte", "frente al noreste"
  {
    const o = orientFromText(t);
    if (o && !(next.orient ?? []).includes(o)) { next.orient = [...(next.orient ?? []), o]; got.push('orientación ' + o.toLowerCase()); }
  }
  ex.forEach(([k, re]) => {
    if (re.test(t) && !next.extras.includes(k)) {
      next.extras = [...next.extras, k];
      got.push(EXTRAS.find((e) => e[0] === k)![1].toLowerCase());
    }
  });
  // Qué quiere tener cerca, y dieta (celíaco, vegetariano...)
  const nearW: [string, RegExp][] = [
    ['sintacc', /celiac|sin tacc|sin gluten|gluten/], ['veggie', /vegetarian|vegan|veggie/], ['dietetica', /dietetica/],
    ['super', /super(mercado)?\b|\bsuper\b/], ['farmacia', /farmacia/], ['escuela', /escuela|colegio/], ['jardin', /jardin de infantes|jardin maternal|guarderia/],
    ['facultad', /facultad|universidad|uncuyo|\butn\b|facu\b/], ['hospital', /hospital|clinica|sanatorio/], ['plaza', /plaza|parque/],
    ['gimnasio', /gimnasio|\bgym\b|club/], ['restaurante', /restaurant|resto\b|gastronom/], ['cafe', /\bcafe|cafeteria/], ['banco', /banco|cajero/], ['nafta', /nafta|estacion de servicio/],
  ];
  nearW.forEach(([c, re]) => {
    if (re.test(t) && !next.near.includes(c)) {
      next.near = [...next.near, c];
      got.push('cerca de ' + (PLACE_CATS.find((x) => x.id === c)?.name.toLowerCase() ?? c));
    }
  });
  const pm = t.match(/(hasta|max\w*|menos de|tope)\s*(usd|u\$s|us\$|\$)?\s*([\d.,]+)\s*(mil|k\b|m\b|millon\w*|palos|lucas)?\s*(usd|dolar\w*|verdes|pesos|\$)?/);
  if (pm) {
    let v = Number(pm[3].replace(/\./g, '').replace(',', '.'));
    const w = pm[4] ?? '';
    v *= /mil|k|lucas/.test(w) ? 1000 : w ? 1_000_000 : 1;
    const curTxt = `${pm[2] ?? ''} ${pm[5] ?? ''}`;
    const cur: Currency = /usd|u\$s|us\$|dolar|verdes/.test(curTxt) ? 'USD' : /pesos|\$/.test(curTxt) ? 'ARS' : /dolar|usd|verdes/.test(t) ? 'USD' : next.cur;
    next.cur = cur;
    next.pmax = Math.round(v);
    next.pmin = null;
    got.push('hasta ' + (cur === 'USD' ? 'USD ' : '$ ') + Math.round(v).toLocaleString('es-AR'));
  }
  return { next, got };
}
