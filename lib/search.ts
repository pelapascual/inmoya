import { allProps, conv, native, avgM2 } from './data';
import { km, spotsOf } from './btc-config';
import { PLACE_CATS } from './places-cats';
import type { Currency, Op, Prop, Tipo, ZoneId } from './types';

export type Extra = 'cochera' | 'patio' | 'pileta' | 'parrilla' | 'pets' | 'credito' | 'priv' | 'drop';
export type Sort = 'rel' | 'asc' | 'desc' | 'm2' | 'new';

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
  cur: Currency;
  tipo: Tipo | 'all';
  zonas: ZoneId[];
  barrio: string;
  dorm: number;
  pmin: number | null;
  pmax: number | null;
  extras: Extra[];
  sort: Sort;
  q: string;
  /** Qué tiene que tener cerca (a menos de 1 km): súper, escuela, opciones sin TACC, etc. */
  near: string[];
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
  sort: 'rel',
  q: '',
  near: [],
});

type SP = { get(k: string): string | null };

export function filtersFromParams(sp: SP): Filters {
  const op: Op = sp.get('op') === 'alquiler' ? 'alquiler' : 'venta';
  const f = freshFilters(op);
  const cur = sp.get('cur');
  if (cur === 'USD' || cur === 'ARS') f.cur = cur;
  const tipo = sp.get('tipo');
  if (tipo === 'Casa' || tipo === 'Depto' || tipo === 'PH') f.tipo = tipo;
  const z = sp.get('zonas');
  if (z) f.zonas = z.split(',').filter(Boolean) as ZoneId[];
  f.barrio = sp.get('barrio') ?? '';
  f.dorm = Number(sp.get('dorm') ?? 0) || 0;
  const pmin = sp.get('pmin');
  const pmax = sp.get('pmax');
  f.pmin = pmin ? Number(pmin) : null;
  f.pmax = pmax ? Number(pmax) : null;
  const ex = sp.get('ex');
  if (ex) f.extras = ex.split(',').filter(Boolean) as Extra[];
  const sort = sp.get('sort') as Sort | null;
  if (sort && ['rel', 'asc', 'desc', 'm2', 'new'].includes(sort)) f.sort = sort;
  f.q = sp.get('q') ?? '';
  const ce = sp.get('cerca');
  if (ce) f.near = ce.split(',').filter((c) => PLACE_CATS.some((x) => x.id === c));
  return f;
}

export function filtersToQuery(f: Partial<Filters> & { op: Op }): string {
  const p = new URLSearchParams();
  if (f.op !== 'venta') p.set('op', f.op);
  const defCur = f.op === 'venta' ? 'USD' : 'ARS';
  if (f.cur && f.cur !== defCur) p.set('cur', f.cur);
  if (f.tipo && f.tipo !== 'all') p.set('tipo', f.tipo);
  if (f.zonas?.length) p.set('zonas', f.zonas.join(','));
  if (f.barrio) p.set('barrio', f.barrio);
  if (f.dorm) p.set('dorm', String(f.dorm));
  if (f.pmin != null) p.set('pmin', String(f.pmin));
  if (f.pmax != null) p.set('pmax', String(f.pmax));
  if (f.extras?.length) p.set('ex', f.extras.join(','));
  if (f.sort && f.sort !== 'rel') p.set('sort', f.sort);
  if (f.q) p.set('q', f.q);
  if (f.near?.length) p.set('cerca', f.near.join(','));
  const s = p.toString();
  return s ? '?' + s : '';
}

export const displayPrice = (p: Prop, cur: Currency) => conv(p.price, native(p), cur);

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function passes(p: Prop, f: Filters, opts: { skipZona?: boolean; skipPrice?: boolean } = {}) {
  if (p.op !== f.op) return false;
  if (f.tipo !== 'all' && p.tipo !== f.tipo) return false;
  if (!opts.skipZona && f.zonas.length && !f.zonas.includes(p.zona)) return false;
  if (f.barrio && p.barrio !== f.barrio) return false;
  if (p.dorms < f.dorm) return false;
  const dp = displayPrice(p, f.cur);
  if (!opts.skipPrice && f.pmin != null && dp < f.pmin) return false;
  if (!opts.skipPrice && f.pmax != null && dp > f.pmax) return false;
  if (!f.extras.every((k) => Boolean(p[k]))) return false;
  if (f.near.length && !f.near.every((c) => nearKm(p, c) <= NEAR_KM)) return false;
  if (f.q) {
    const hay = norm(`${p.calle} ${p.barrio} ${p.tipo}`);
    if (!norm(f.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}

/** Distancia (km) a lo más cercano de un rubro. Usa los lugares reales si ya se cargaron. */
export const NEAR_KM = 1;
export const nearKm = (p: Prop, cat: string) => spotsOf(cat).reduce((m, o) => Math.min(m, km(p, o)), 99);

const relevance = (p: Prop) => (p.drop ? 2 : 0) + (p.src > 1 ? 1 : 0) - p.days / 20 + (p.credito ? 0.5 : 0);

export function search(f: Filters): Prop[] {
  const list = allProps().filter((p) => passes(p, f));
  const dp = (p: Prop) => displayPrice(p, f.cur);
  const m2r = (p: Prop) => p.price / p.m2 / avgM2(p.op, p.zona);
  const sorters: Record<Sort, (a: Prop, b: Prop) => number> = {
    rel: (a, b) => relevance(b) - relevance(a),
    asc: (a, b) => dp(a) - dp(b),
    desc: (a, b) => dp(b) - dp(a),
    m2: (a, b) => m2r(a) - m2r(b),
    new: (a, b) => a.days - b.days,
  };
  return list.sort(sorters[f.sort]);
}

// ——— Lenguaje natural simple para el asistente "Ya" ———

const ZONE_WORDS: Record<ZoneId, string[]> = {
  ciudad: ['ciudad', 'centro', 'capital', 'seccion', 'civico', 'arístides', 'aristides'],
  gc: ['godoy', 'bombal', 'palmares', 'trapiche', 'hipodromo'],
  guay: ['guaymallen', 'dorrego', 'villa nueva', 'san jose', 'bermejo'],
  lasheras: ['las heras', 'challao', 'dalvian', 'plumerillo', 'panquehua'],
  maipu: ['maipu', 'russell', 'coquimbito', 'luzuriaga'],
  chacras: ['chacras'],
  lujan: ['lujan', 'vistalba', 'drummond', 'carrodilla', 'perdriel'],
};

export function parseNatural(text: string, prev: Filters): { next: Filters; got: string[] } {
  const t = norm(text);
  const got: string[] = [];
  let next: Filters = { ...prev };
  if (/alquil|renta/.test(t)) {
    next = { ...freshFilters('alquiler'), extras: next.extras, near: next.near };
    got.push('alquiler');
  } else if (/compr|venta|vend/.test(t)) {
    next = { ...freshFilters('venta'), extras: next.extras, near: next.near };
    got.push('compra');
  }
  if (/\bcasa/.test(t)) {
    next.tipo = 'Casa';
    got.push('casa');
  } else if (/depto|departamento|monoambiente/.test(t)) {
    next.tipo = 'Depto';
    got.push('departamento');
  } else if (/\bph\b/.test(t)) {
    next.tipo = 'PH';
    got.push('PH');
  }
  const d = t.match(/(\d)\s*(dorm|hab|cuarto|pieza)/);
  if (d) {
    next.dorm = Math.min(4, Number(d[1]));
    got.push(d[1] + '+ dorm.');
  }
  const zs = (Object.keys(ZONE_WORDS) as ZoneId[]).filter((id) => ZONE_WORDS[id].some((w) => t.includes(w)));
  if (zs.length) {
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
