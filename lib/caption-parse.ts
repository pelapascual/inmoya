// Moya lee el texto de un posteo de Instagram y completa la ficha de la propiedad.
// Todo se resuelve en el navegador, sin pedir nada a Instagram: la inmobiliaria pega el texto que ya escribió.

import { ZONES } from './data';
import { freshFilters, parseNatural, ZONE_WORDS } from './search';
import type { Currency, Op, Tipo, ZoneId } from './types';

const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export interface CaptionResult {
  op?: Op;
  tipo?: Tipo;
  zona?: ZoneId;
  barrio?: string;
  price?: number;
  currency?: Currency;
  m2?: number;
  m2t?: number;
  dorms?: number;
  baths?: number;
  cochera?: number;
  feats: Record<string, boolean>;
  description: string;
  /** Lo que entendió, para mostrarlo: "casa", "3 dorm.", "USD 185.000"… */
  got: string[];
}

const num = (s: string) => {
  // 185.000 / 185,000 / 185000 / 1.250.000 / 92,5
  const clean = s.replace(/\s/g, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(clean)) return Number(clean.replace(/[.,]/g, ''));
  return Number(clean.replace(',', '.'));
};

function parsePrice(t: string): { price: number; currency: Currency } | null {
  // "USD 185.000", "u$s 185 mil", "US$185k", "$ 650.000", "185.000 dólares", "650 mil pesos"
  const re = /(usd|u\$s|us\$|u\$d|\$)\s*([\d][\d.,]*)\s*(mil\b|k\b|millon\w*|m\b)?|([\d][\d.,]*)\s*(mil\b|k\b|millon\w*)?\s*(usd|dolares|dolar|verdes|pesos)/g;
  let best: { price: number; currency: Currency } | null = null;
  for (const m of t.matchAll(re)) {
    const curTxt = m[1] ?? m[6] ?? '';
    const raw = m[2] ?? m[4];
    const mult = m[3] ?? m[5] ?? '';
    let v = num(raw);
    if (!Number.isFinite(v) || v <= 0) continue;
    v *= /mil|k/.test(mult) ? 1000 : /millon|^m$/.test(mult) ? 1_000_000 : 1;
    const currency: Currency = /\$$/.test(curTxt) && curTxt === '$' ? 'ARS' : /pesos/.test(curTxt) ? 'ARS' : 'USD';
    // Expensas y similares no son el precio
    const before = t.slice(Math.max(0, (m.index ?? 0) - 20), m.index);
    if (/expensa|exp\.|reserva|sena|comision/.test(before)) continue;
    if (v < 1000) continue;
    if (!best) best = { price: Math.round(v), currency };
  }
  return best;
}

export function parseCaption(text: string): CaptionResult {
  const t = norm(text).replace(/(\d)\s*(ta|ra|da|ma|va|na|a|°|º|ª)?\s+seccion/g, '$1 seccion');
  const got: string[] = [];
  const r: CaptionResult = { feats: {}, description: '', got };

  if (/alquil|en renta|\/mes|por mes|mensual/.test(t)) r.op = 'alquiler';
  else if (/venta|vendo|vende|en venta/.test(t)) r.op = 'venta';
  if (r.op) got.push(r.op === 'venta' ? 'venta' : 'alquiler');

  const nat = parseNatural(text, freshFilters(r.op ?? 'venta'));
  // "Casa en lote de 600 m²" es una casa, no un terreno.
  const vivienda = /\bcasa\b|chalet|duplex|depto|departamento|monoambiente|\bph\b|dormitorio/.test(t);
  if (vivienda && ['Terreno', 'Cochera', 'Local'].includes(nat.next.tipo)) {
    r.tipo = /depto|departamento|monoambiente/.test(t) ? 'Depto' : /\bph\b/.test(t) ? 'PH' : 'Casa';
    got.push(r.tipo === 'Depto' ? 'departamento' : r.tipo.toLowerCase());
  } else if (nat.next.tipo !== 'all') {
    r.tipo = nat.next.tipo;
    got.push(nat.got.find((g) => !['alquiler', 'compra'].includes(g) && !/zona|dorm|hasta|cerca|\+/.test(g)) ?? r.tipo.toLowerCase());
  }

  // Barrio exacto primero (nos da la zona), si no, la zona por palabras.
  for (const z of ZONES) {
    const b = z.barrios.find((b) => {
      const nb = norm(b).replace(/^b[ºo°]?\s+/, '').replace('ª', '');
      if (/^\d seccion$/.test(nb)) return new RegExp(`\\b${nb}`).test(t);
      return nb.length > 3 && t.includes(nb);
    });
    if (b) {
      r.zona = z.id as ZoneId;
      r.barrio = b;
      break;
    }
  }
  if (!r.zona) {
    const z = (Object.keys(ZONE_WORDS) as ZoneId[]).find((id) => ZONE_WORDS[id].some((w) => t.includes(w)));
    if (z) r.zona = z;
  }
  if (r.zona) got.push(r.barrio ? `${r.barrio}` : ZONES.find((z) => z.id === r.zona)!.name);

  const p = parsePrice(t);
  if (p) {
    r.price = p.price;
    r.currency = p.currency;
    got.push((p.currency === 'USD' ? 'USD ' : '$ ') + p.price.toLocaleString('es-AR'));
    if (!r.op && p.currency === 'ARS' && p.price < 5_000_000) r.op = 'alquiler';
  }

  const d = t.match(/(\d{1,2})\s*(dormitorios?|dorm\b|dorm\.|habitaciones?|hab\b|hab\.|cuartos?|piezas?)/);
  if (d) { r.dorms = Number(d[1]); got.push(`${r.dorms} dorm.`); }
  else if (/monoambiente/.test(t)) { r.dorms = 0; got.push('monoambiente'); }
  const ba = t.match(/(\d)\s*(banos?|bano)/);
  if (ba) { r.baths = Number(ba[1]); got.push(`${r.baths} ${r.baths > 1 ? 'baños' : 'baño'}`); }
  const co = t.match(/(\d)\s*(cocheras|cochera|autos?)/);
  if (co) r.cochera = Number(co[1]);
  else if (/cochera|garage|garaje/.test(t)) r.cochera = 1;
  if (r.cochera) got.push(r.cochera > 1 ? `${r.cochera} cocheras` : 'cochera');

  // Superficies: "180 m2 cubiertos", "lote de 600 m²", "terreno 600mts", "sup. total 600 m2"
  const m2re = /([\d][\d.,]*)\s*(m2|m²|mts2?|metros cuadrados|metros)/g;
  for (const m of t.matchAll(m2re)) {
    const v = num(m[1]);
    if (!Number.isFinite(v) || v <= 0) continue;
    const ctx = t.slice(Math.max(0, (m.index ?? 0) - 25), (m.index ?? 0) + m[0].length + 15);
    if (/terreno|lote|total|parcela|frente/.test(ctx) && !/cubiert/.test(ctx)) r.m2t ??= v;
    else r.m2 ??= v;
  }
  if (r.m2) got.push(`${r.m2.toLocaleString('es-AR')} m² cub.`);
  if (r.m2t) got.push(`${r.m2t.toLocaleString('es-AR')} m² terreno`);

  const F: [string, RegExp, string][] = [
    ['patio', /patio|jardin(?! de infantes| maternal)/, 'patio'], ['pileta', /pileta|piscina/, 'pileta'], ['parrilla', /parrilla|quincho|asador/, 'parrilla'],
    ['aire', /aire acondicionado|split|a\/a/, 'aire'], ['pets', /mascota|pet friendly/, 'mascotas'], ['priv', /barrio privado|barrio cerrado|country|seguridad 24/, 'barrio privado'],
    ['credito', /apto credito|apto hipotec|apta credito/, 'apto crédito'], ['amob', /amoblad|amueblad/, 'amoblado'],
  ];
  for (const [k, re, l] of F) if (re.test(t)) { r.feats[k] = true; got.push(l); }

  // Descripción: el texto sin hashtags ni menciones, sin líneas vacías de más.
  r.description = text
    .replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '$1')
    .replace(/(^|\s)@[\w.]+/g, '$1')
    .split('\n')
    .map((l) => l.replace(/\s+$/g, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 5000);
  return r;
}
