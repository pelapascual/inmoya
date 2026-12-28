import 'server-only';
import { guessTipo } from '@/lib/tipos';
import type { Op, Tipo } from '@/lib/types';
import { TEMP_HOSTS } from '@/lib/temporario';
import { ZONES } from '@/lib/data';
import { DOLAR } from '@/lib/data';
import { normOrient, orientFromText } from '@/lib/orient';

// Lectores de avisos: planillas (CSV), feeds XML de sistemas de gestión, páginas de avisos propios y texto pegado.
// Todo termina en un "borrador" que la inmobiliaria revisa antes de publicar.

export interface Draft {
  external_id?: string; op: Op; tipo: Tipo; title?: string; zona: string; barrio?: string; calle?: string;
  price: number; exp: number; m2: number; m2t: number; amb: number; dorms: number; baths: number; cochera: number; antig: number;
  /** Norte, Noreste... ('' o ausente = sin dato). */
  orient?: string;
  description?: string; feats: Record<string, boolean>; photoUrls: string[]; media: { url: string }[]; missing: string[];
  /** Página de donde salió el aviso (importar por link). */
  sourceUrl?: string;
  /** Datos extra (temporario: limpieza, huéspedes, link de Airbnb...). */
  attrs?: Record<string, string | number | boolean>;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const ZONE_WORDS: [RegExp, string][] = [
  [/chacras/, 'chacras'], [/lujan|vistalba|drummond|carrodilla|perdriel/, 'lujan'], [/godoy cruz|palmares|bombal|trapiche|villa hipodromo/, 'gc'],
  [/guaymallen|dorrego|villa nueva|bermejo|san jose/, 'guay'], [/las heras|challao|plumerillo|dalvian|panquehua/, 'lasheras'],
  [/maipu|russell|coquimbito|luzuriaga/, 'maipu'], [/ciudad|capital|seccion|barrio civico|mendoza/, 'ciudad'],
];

export function guessZone(text: string) {
  const t = norm(text);
  for (const z of ZONES) for (const b of z.barrios) if (t.includes(norm(b))) return { zona: z.id, barrio: b };
  for (const [re, id] of ZONE_WORDS) if (re.test(t)) return { zona: id, barrio: undefined };
  return { zona: '', barrio: undefined };
}

const toNum = (s: string | undefined) => {
  if (!s) return 0;
  const clean = s.replace(/\s/g, '');
  // 185.000 / 185,000 / 185000,50
  const n = Number(clean.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

/** Saca datos de un texto libre (aviso de Marketplace, descripción, título). */
export function fromText(text: string): Draft {
  const t = norm(text);
  const temp = /temporari|por noche|la noche|por dia\b|x noche|\/noche|huesped|check.?in|airbnb|booking/.test(t);
  const op: Op = temp ? 'temporario' : /alquil|alquiler|renta|por mes|mensual/.test(t) && !/venta|vendo|se vende/.test(t) ? 'alquiler' : /alquil/.test(t) && /vend/.test(t) ? 'venta' : /alquil/.test(t) ? 'alquiler' : 'venta';
  const dorm = t.match(/(\d+)\s*(dorm|habitac|cuartos|recamaras|dormitorios)/);
  // Mira el principio del aviso (título); si habla de dormitorios es para vivir, aunque mencione "locales" cerca.
  const g = guessTipo(t.slice(0, 160));
  const tipo: Tipo = dorm && !['Casa', 'Depto', 'PH', 'Quinta'].includes(g) ? (/depto|departamento|dpto|monoamb/.test(t) ? 'Depto' : /\bph\b|duplex/.test(t) ? 'PH' : 'Casa') : g;
  const amb = t.match(/(\d+)\s*amb/);
  const bano = t.match(/(\d+)\s*ban/);
  const m2s = [...t.matchAll(/(\d[\d.,]*)\s*(m2|m²|mts2?|metros)/g)].map((m) => toNum(m[1])).filter((n) => n > 10 && n < 100000);
  const coch = t.match(/(\d+)\s*cochera/);
  let price = 0;
  let cur: 'USD' | 'ARS' | null = null;
  const usd = text.match(/(?:u\$s|us\$|usd|u\$d|dolares|dólares)\s*(\d[\d.,]*)\s*(mil|k)?|(?<![\w.,])(\d[\d.,]*\d|\d)\s*(mil|k)?\s*(?:usd|dolares|dólares|u\$s)/i);
  const ars = text.match(/\$\s*(\d[\d.,]*)\s*(mil|k)?/);
  if (usd) {
    price = toNum(usd[1] || usd[3]) * ((usd[2] || usd[4]) ? 1000 : 1);
    cur = 'USD';
  } else if (ars) {
    price = toNum(ars[1]) * (ars[2] ? 1000 : 1);
    cur = 'ARS';
  }
  const expM = text.match(/expensas[^\d$]*\$?\s*([\d.,]+)\s*(mil|k)?/i);
  const native = op === 'venta' ? 'USD' : 'ARS';
  if (cur && cur !== native) price = native === 'USD' ? Math.round(price / DOLAR) : Math.round(price * DOLAR);
  const z = guessZone(text);
  const feats = {
    pileta: /pileta|piscina/.test(t), patio: /patio|jardin|parque/.test(t), parrilla: /parrill|asador|quincho/.test(t),
    pets: /mascota|pet friendly/.test(t) && !/no (se )?acepta(n)? mascotas|sin mascotas/.test(t), credito: /apto credito|apto banco/.test(t),
    amob: /amoblad|amueblad/.test(t), aire: /aire acondicionado|split/.test(t), priv: /barrio (privado|cerrado)|country|seguridad 24/.test(t),
  };
  const dorms = dorm ? Number(dorm[1]) : amb ? Math.max(0, Number(amb[1]) - 1) : 0;
  // La menor superficie del texto suele ser la cubierta, pero puede ser la de un quincho o una cochera: descartamos las que no alcanzan para los dormitorios.
  const cub = m2s.filter((n) => n >= dorms * 15);
  // Si el aviso lo dice con todas las letras ("Superficie cubierta: 286 m²", "114 m² cubiertos", "Terreno: 1.500 m²"), eso manda.
  const said = (re: RegExp) => { const m = t.match(re); const v = m ? toNum(m[1]) : 0; return v > 10 && v < 100000 ? v : 0; };
  const U = '(?:m2|m²|mts2?|metros(?: cuadrados)?)';
  const cubSaid = said(new RegExp(`(?:superficie|sup\\.?) cubierta\\s*:?\\s*(?:de\\s*)?(\\d[\\d.,]*)\\s*${U}`)) || said(new RegExp(`(\\d[\\d.,]*)\\s*${U}\\s*(?:de superficie )?cubiert[oa]s?`));
  const totSaid = said(new RegExp(`(?:terreno|lote|(?:superficie|sup\\.?) (?:total|del terreno))\\s*:?\\s*(?:de\\s*)?(\\d[\\d.,]*)\\s*${U}`));
  const d: Draft = {
    op, tipo, zona: z.zona, barrio: z.barrio, price, exp: expM ? toNum(expM[1]) * (expM[2] ? 1000 : 1) : 0,
    m2: tipo === 'Terreno' ? cubSaid : cubSaid || (cub.length ? Math.min(...cub) : 0), m2t: Math.max(totSaid || (m2s.length ? Math.max(...m2s) : 0), cubSaid), amb: amb ? Number(amb[1]) : dorms + 1, dorms,
    baths: bano ? Number(bano[1]) : 1, cochera: coch ? Number(coch[1]) : /cochera|garage|garaje/.test(t) ? 1 : 0, antig: /a estrenar|estrenar/.test(t) ? 0 : 0,
    orient: orientFromText(text) || undefined,
    description: text.trim().slice(0, 5000), feats, photoUrls: [], media: [], missing: [],
  };
  if (op === 'temporario') {
    const a: Record<string, number> = {};
    const h = t.match(/(\d+)\s*(huespedes|personas|pax|guests)/);
    if (h) a.t_hues = Number(h[1]);
    const mn = t.match(/(?:minimo|min\.?)\s*(?:de\s*)?(\d+)\s*noches?/);
    if (mn) a.t_min = Number(mn[1]);
    const lp = text.match(/limpieza[^\d$]*\$?\s*(\d[\d.,]*)\s*(mil|k)?/i);
    if (lp) a.t_limp = toNum(lp[1]) * (lp[2] ? 1000 : 1);
    d.attrs = a;
    d.exp = 0;
  }
  return withMissing(d);
}

function withMissing(d: Draft): Draft {
  d.missing = [];
  if (!d.price) d.missing.push('precio');
  if (!d.zona) d.missing.push('zona');
  if (!d.m2) d.missing.push('m²');
  if (!d.calle) d.missing.push('dirección');
  return d;
}

const pickMeta = (html: string, prop: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*>`, 'gi');
  return [...html.matchAll(re)].map((m) => m[0].match(/content=["']([^"']*)["']/i)?.[1] ?? '').filter(Boolean);
};
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

/** Lee una página de aviso (de un portal o de la web de la inmobiliaria). */
export function fromPage(html: string, url: string): Draft {
  const title = decode(pickMeta(html, 'og:title')[0] || html.match(/<title[^>]*>([^<]*)/i)?.[1] || '').trim();
  const desc = decode(pickMeta(html, 'og:description')[0] || pickMeta(html, 'description')[0] || '');
  const images = new Set(pickMeta(html, 'og:image').map(decode));
  let ld: Record<string, unknown>[] = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const j = JSON.parse(m[1]);
      ld = ld.concat(Array.isArray(j) ? j : j['@graph'] ?? [j]);
    } catch {}
  }
  let ldText = '';
  for (const o of ld) {
    const img = (o as { image?: unknown }).image;
    (Array.isArray(img) ? img : img ? [img] : []).forEach((i) => images.add(typeof i === 'string' ? i : String((i as { url?: string }).url ?? '')));
    const offers = (o as { offers?: { price?: unknown; priceCurrency?: string } }).offers;
    if (offers?.price) ldText += ` ${offers.priceCurrency === 'USD' ? 'USD' : '$'} ${offers.price} `;
    const fs = (o as { floorSize?: { value?: unknown } }).floorSize;
    if (fs?.value) ldText += ` ${fs.value} m2 `;
    const rooms = (o as { numberOfRooms?: unknown; numberOfBedrooms?: unknown });
    if (rooms.numberOfBedrooms) ldText += ` ${rooms.numberOfBedrooms} dormitorios `;
    const addr = (o as { address?: { streetAddress?: string; addressLocality?: string } }).address;
    if (addr?.addressLocality) ldText += ` ${addr.addressLocality} `;
  }
  const body = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).slice(0, 20000);
  const d = fromText(`${title}. ${desc}. ${ldText} ${body.slice(0, 4000)}`);
  d.title = title.split(/[|–-]\s*(zonaprop|argenprop|inmoclick|mercadolibre|inmoup)/i)[0].trim().slice(0, 90) || undefined;
  d.description = desc || d.description?.slice(0, 1500);
  const seeds = [...images].filter((u) => /^https?:\/\//.test(u)).map((u) => new URL(u, url).toString());
  d.photoUrls = pickGallery(seeds, galleryCandidates(html, url), url);
  d.external_id = url;
  d.sourceUrl = url;
  // Airbnb, Booking, Vrbo...: siempre es temporario; guardamos el link para mostrar "también en Airbnb".
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, ''); } catch {}
  if (TEMP_HOSTS.test(host)) {
    const t = norm(`${title} ${desc}`);
    const n = (re: RegExp) => Number(t.match(re)?.[1] ?? 0);
    d.op = 'temporario';
    d.exp = 0;
    d.attrs = { ...(d.attrs ?? {}), t_link: url };
    const hues = n(/(\d+)\s*(huespedes|guests|personas)/);
    if (hues) d.attrs.t_hues = hues;
    const hab = n(/(\d+)\s*(habitacion|dormitorio|bedroom|recamara)/);
    if (hab) { d.dorms = hab; d.amb = hab + 1; }
    const ban = n(/(\d+(?:[.,]5)?)\s*(banos?|bath)/);
    if (ban) d.baths = Math.ceil(ban);
    if (/departamento|apartment|depto|loft|condo/.test(t)) d.tipo = 'Depto';
    else if (/cabana|cabin|casa de campo|\bquinta/.test(t)) d.tipo = 'Quinta';
    else if (/casa|house|home|villa/.test(t)) d.tipo = 'Casa';
    d.title = title.split(/\s[·|–-]\s/)[0].trim().slice(0, 90) || d.title;
    // Airbnb y Booking no muestran el precio por noche sin fechas: lo completa el dueño.
    if (d.price > 2_000_000) d.price = 0;
  }
  return withMissing(d);
}

// ——— Planillas CSV ———
export function parseCSV(text: string): Record<string, string>[] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ';' : firstLine.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell), rows.push(row), (row = []), (cell = '');
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...rest] = rows.filter((r) => r.some((x) => x.trim()));
  if (!head) return [];
  const keys = head.map((h) => norm(h.trim()));
  return rest.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

const SYN: Record<string, string[]> = {
  id: ['id', 'codigo', 'code', 'referencia', 'ref', 'reference_code', 'external_id', 'id_propiedad'],
  titulo: ['titulo', 'title', 'publication_title', 'nombre'],
  operacion: ['operacion', 'operation', 'tipo_operacion', 'operation_type', 'operacion_tipo'],
  tipo: ['tipo', 'type', 'property_type', 'tipo_propiedad', 'tipologia'],
  zona: ['zona', 'zone', 'localidad', 'location', 'departamento', 'ciudad', 'city', 'partido'],
  barrio: ['barrio', 'neighborhood', 'neighbourhood', 'sublocalidad'],
  calle: ['direccion', 'calle', 'address', 'fake_address', 'domicilio'],
  precio: ['precio', 'price', 'valor', 'monto'],
  moneda: ['moneda', 'currency', 'divisa'],
  expensas: ['expensas', 'expenses'],
  m2: ['m2', 'm2_cubiertos', 'superficie_cubierta', 'roofed_surface', 'sup_cubierta', 'covered_area'],
  m2t: ['m2_totales', 'superficie_total', 'total_surface', 'sup_total', 'm2t'],
  ambientes: ['ambientes', 'room_amount', 'rooms'],
  dormitorios: ['dormitorios', 'dorms', 'suite_amount', 'bedrooms', 'habitaciones'],
  banos: ['banos', 'bathroom_amount', 'bathrooms'],
  cocheras: ['cocheras', 'parking_lot_amount', 'garage', 'cochera'],
  antiguedad: ['antiguedad', 'age'],
  orientacion: ['orientacion', 'orientation', 'orient', 'disposition', 'frente'],
  descripcion: ['descripcion', 'description', 'rich_description', 'detalle'],
  fotos: ['fotos', 'photos', 'imagenes', 'images', 'foto', 'pictures'],
  video: ['video', 'videos', 'youtube', 'tour', 'tour360'],
};
const get = (r: Record<string, string>, k: string) => {
  for (const s of SYN[k]) if (r[s] != null && r[s] !== '') return r[s];
  return '';
};

export function fromRecord(r: Record<string, string>, extraImages: string[] = []): Draft {
  const all = Object.values(r).join(' ');
  const opTxt = norm(get(r, 'operacion'));
  const tipoTxt = norm(get(r, 'tipo'));
  const base = fromText(`${get(r, 'titulo')} ${get(r, 'descripcion')}`);
  const op: Op = /temp|noche|vacac/.test(opTxt) ? 'temporario' : /alq|rent/.test(opTxt) ? 'alquiler' : opTxt ? 'venta' : base.op;
  const tipo = tipoTxt ? guessTipo(tipoTxt) : base.tipo;
  const z = guessZone(`${get(r, 'barrio')} ${get(r, 'zona')} ${get(r, 'calle')}`);
  let price = toNum(get(r, 'precio'));
  const cur = /usd|u\$|dol/.test(norm(get(r, 'moneda') || get(r, 'precio'))) ? 'USD' : get(r, 'moneda') || /\$/.test(get(r, 'precio')) ? 'ARS' : op === 'venta' ? 'USD' : 'ARS';
  const native = op === 'venta' ? 'USD' : 'ARS';
  if (price && cur !== native) price = native === 'USD' ? Math.round(price / DOLAR) : Math.round(price * DOLAR);
  const photos: string[] = [...(get(r, 'fotos').match(/https?:\/\/[^\s|,;"']+/g) ?? []), ...extraImages];
  const media = (get(r, 'video').match(/https:\/\/[^\s|,;"']+/g) ?? []).map((url) => ({ url }));
  const n = (k: string) => toNum(get(r, k));
  const d: Draft = {
    ...base, external_id: get(r, 'id') || undefined, op, tipo, title: get(r, 'titulo').slice(0, 90) || undefined, zona: z.zona || base.zona,
    barrio: get(r, 'barrio') || z.barrio || base.barrio, calle: get(r, 'calle') || undefined, price: price || base.price, exp: n('expensas') || base.exp,
    m2: n('m2') || base.m2, m2t: n('m2t') || n('m2') || base.m2t, amb: n('ambientes') || base.amb, dorms: n('dormitorios') || base.dorms,
    baths: n('banos') || base.baths, cochera: n('cocheras') || base.cochera, antig: n('antiguedad'), orient: normOrient(get(r, 'orientacion')) || base.orient, description: get(r, 'descripcion') || undefined,
    photoUrls: [...new Set(photos)].slice(0, 40), media,
  };
  if (!all.trim()) d.missing.push('todo');
  return withMissing(d);
}

/** Feed XML genérico (Tokko, Xintel, Kiteprop y la mayoría de los sistemas exportan algo parecido). */
export function parseXML(xml: string): { rec: Record<string, string>; images: string[] }[] {
  const out: { rec: Record<string, string>; images: string[] }[] = [];
  const tag = ['property', 'propiedad', 'inmueble', 'aviso', 'listing', 'ad', 'item', 'object'].find((t) => new RegExp(`<${t}[\\s>]`, 'i').test(xml));
  if (!tag) return out;
  const items = xml.match(new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'gi')) ?? [];
  for (const it of items.slice(0, 2000)) {
    const rec: Record<string, string> = {};
    for (const m of it.matchAll(/<([a-zA-Z_][\w.-]*)(?:\s[^>]*)?>(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))<\/\1>/g)) {
      const k = norm(m[1].replace(/^.*:/, ''));
      const v = decode((m[2] ?? m[3] ?? '').trim());
      if (v && !rec[k]) rec[k] = v;
    }
    const images = [...it.matchAll(/https?:\/\/[^\s<>"']+\.(?:jpe?g|png|webp)(?:\?[^\s<>"']*)?/gi)].map((m) => decode(m[0]));
    out.push({ rec, images: [...new Set(images)] });
  }
  return out;
}

export const CSV_TEMPLATE =
  'codigo;operacion;tipo;zona;barrio;direccion;precio;moneda;expensas;m2_cubiertos;m2_totales;ambientes;dormitorios;banos;cocheras;antiguedad;orientacion;descripcion;fotos;video\n' +
  'A-101;venta;casa;Chacras de Coria;Chacras de Coria;Viamonte 4200;185000;USD;0;160;600;4;3;2;1;10;Norte;"Casa con pileta y vista a la precordillera";https://tusitio.com/foto1.jpg|https://tusitio.com/foto2.jpg;https://www.youtube.com/watch?v=xxxx\n' +
  'A-102;alquiler;departamento;Ciudad;5ª Sección;Belgrano 1100;650000;ARS;85000;55;60;2;1;1;0;5;Noreste;"Depto luminoso cerca del parque";;\n';

// ---------- Galería: juntar TODAS las fotos del aviso ----------
const IMG_RE = /https?:\/\/[^\s"'<>()\\,]+?\.(?:jpe?g|png|webp|avif)(?:\?[^\s"'<>()\\]*)?/gi;
const JUNK = /(logo|icon|favicon|avatar|sprite|placeholder|banner|badge|flag|emoji|marker|pin[-_.]|loading|spinner|blank|pixel|1x1|watermark|whatsapp|facebook|instagram|google|apple-touch|qr[-_.]|\/ads?\/|publicidad)/i;

/** Clave para detectar la misma foto en distintos tamaños. */
function photoKey(u: string) {
  try {
    const x = new URL(u);
    const p = x.pathname.toLowerCase()
      .replace(/\/(thumbs?|thumbnails?|small|medium|large|big|full|original|resized?|\d{2,4}x\d{2,4}|w_?\d+|h_?\d+)\//g, '/')
      .replace(/[-_.](thumb|small|medium|large|big|full|orig|sm|md|lg|xl|\d{2,4}x\d{2,4}|w\d{2,4}|h\d{2,4}|\d{3,4}w?)(?=\.[a-z]+$)/g, '')
      .replace(/\.(jpe?g|png|webp|avif)$/, '');
    return x.hostname.replace(/^(img|images?|static|cdn|media)\d*\./, '') + p;
  } catch { return u; }
}
/** Puntaje de "tamaño" para quedarse con la versión más grande. */
function sizeScore(u: string) {
  const l = u.toLowerCase();
  let s = 0;
  const m = l.match(/(\d{3,4})x(\d{3,4})/); if (m) s = Number(m[1]);
  const w = l.match(/[?&/_-]w(?:idth)?[=_]?(\d{3,4})/); if (w) s = Math.max(s, Number(w[1]));
  if (/thumb|small|_s\.|-s\.|\/s\//.test(l)) s -= 500;
  if (/full|original|large|big|_xl|-xl|1600|1920|2048/.test(l)) s += 400;
  return s;
}

/** Saca todas las URLs de imágenes del HTML (atributos, srcset, data-src, JSON embebido, scripts). */
export function galleryCandidates(html: string, base: string): string[] {
  const txt = html
    .replace(/\\+u002[fF]/g, '/').replace(/\\+\//g, '/').replace(/\\+u0026/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x2F;/gi, '/');
  const out: string[] = [];
  // srcset / data-srcset: quedarse con el candidato más ancho
  for (const m of txt.matchAll(/(?:data-)?srcset=["']([^"']+)["']/gi)) {
    const parts = m[1].split(',').map((s) => s.trim().split(/\s+/)).filter((p) => p[0]);
    parts.sort((a, b) => parseFloat(b[1] || '0') - parseFloat(a[1] || '0'));
    if (parts[0]) out.push(parts[0][0]);
  }
  // atributos sueltos con rutas relativas (src, data-src, data-lazy, data-original, href, content)
  for (const m of txt.matchAll(/(?:src|data-[a-z-]*src|data-lazy|data-original|data-full|data-zoom(?:-image)?|data-image|href|content)=["']([^"']+?\.(?:jpe?g|png|webp|avif)(?:\?[^"']*)?)["']/gi)) out.push(m[1]);
  // optimizadores de imágenes (/_next/image?url=..., cdn-cgi, etc.): la original va codificada
  for (const m of txt.matchAll(/[?&](?:url|src|image)=(https?%3A%2F%2F[^&"'\s]+)/gi)) { try { out.push(decodeURIComponent(m[1])); } catch {} }
  // cualquier URL absoluta de imagen en el resto (JSON embebido, scripts, estilos)
  for (const m of txt.matchAll(IMG_RE)) out.push(m[0]);
  const seen = new Set<string>();
  const res: string[] = [];
  for (const raw of out) {
    let u: string;
    try { u = new URL(decode(raw).trim(), base).toString(); } catch { continue; }
    if (!/^https?:/.test(u) || JUNK.test(u) || /\.svg(\?|$)/i.test(u)) continue;
    if (seen.has(u)) continue;
    seen.add(u); res.push(u);
  }
  return res;
}

/** Elige las fotos del aviso (no las de "propiedades similares") y saca duplicados por tamaño. */
export function pickGallery(seeds: string[], cands: string[], pageUrl: string, max = 40): string[] {
  const all = [...seeds, ...cands];
  let chosen = all;
  const dir = (u: string) => { try { const x = new URL(u); return x.hostname + x.pathname.replace(/\/[^/]*$/, '/'); } catch { return ''; } };
  if (seeds.length) {
    // 1) mismas carpetas que la foto principal
    const dirs = new Set(seeds.map(dir));
    const sameDir = all.filter((u) => dirs.has(dir(u)));
    // 2) rutas que llevan los números del link del aviso (ej. /79085/335/)
    let ids: string[] = [];
    try { ids = (new URL(pageUrl).pathname.match(/\d{2,}/g) ?? []); } catch {}
    const seedIds = ids.filter((id) => seeds.some((s) => new RegExp(`[/_=-]${id}(?:[/_.-]|$)`).test(s)));
    const byId = seedIds.length ? all.filter((u) => seedIds.every((id) => new RegExp(`[/_=-]${id}(?:[/_.-]|$)`).test(u))) : [];
    const uniq = (a: string[]) => new Set(a.map(photoKey)).size;
    const best = [sameDir, byId].sort((a, b) => uniq(b) - uniq(a))[0];
    // Si la carpeta es genérica (comparte fotos de otros avisos), ids gana; si nada sirve, quedamos con las semillas + mismo host
    if (uniq(best) > uniq(seeds)) chosen = best;
    else {
      const hosts = new Set(seeds.map((s) => { try { return new URL(s).hostname; } catch { return ''; } }));
      const sameHost = all.filter((u) => { try { return hosts.has(new URL(u).hostname); } catch { return false; } });
      chosen = uniq(sameHost) <= 60 ? sameHost : seeds;
    }
  }
  const byKey = new Map<string, string>();
  for (const u of chosen) {
    const k = photoKey(u);
    const prev = byKey.get(k);
    if (!prev || sizeScore(u) > sizeScore(prev)) byKey.set(k, u);
  }
  return [...byKey.values()].slice(0, max);
}
