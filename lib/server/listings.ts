import 'server-only';
import { regionBySlug } from '@/lib/geo';
import { geoShows } from '@/lib/geo-state';
import { publicPhoto, wmEffective } from './watermark';
import { geoNow } from './geo-state';
import { db, now } from './db';
import { MIN_M2, ZONES, m2Ratio } from '@/lib/data';
import type { MediaLink, Prop, ZoneId } from '@/lib/types';
import { isTipo, tipoDef, type Attrs } from '@/lib/tipos';
import { opFrom } from '@/lib/temporario';
import { metaInOrder, type PhotoMeta } from '@/lib/gallery';
import { normOrient } from '@/lib/orient';

/** Las propiedades reales usan ids desde 10000 en el sitio público, así no chocan con las de ejemplo. */
export const PUBLIC_OFFSET = 10000;

export interface ListingRow {
  id: number; business_id: number; status: string; paid_until?: number | null; reject_reason: string | null; op: string; tipo: string; title: string | null;
  region: string; zona: string; barrio: string | null; calle: string | null; price: number; currency: string; exp: number;
  m2: number; m2t: number; amb: number; dorms: number; baths: number; cochera: number; antig: number; feats: string;
  calef: string | null; orient: string | null; piso: number; description: string | null; photos: string; media: string;
  instagram: string | null; source: string; external_id: string | null; featured_until: number | null;
  created_at: number; updated_at: number; published_at: number | null; bumped_at?: number | null; prev_price: number | null; lat?: number | null; lon?: number | null; attrs?: string | null; photo_meta?: string | null;
  /** Fotos importadas de portales con marca de agua, en pausa (JSON de {u, from}). */
  photos_held?: string;
}

export type Feats = Partial<Record<'patio' | 'pileta' | 'parrilla' | 'pets' | 'credito' | 'amob' | 'aire' | 'priv', boolean>>;
export const FEATS: [keyof Feats, string][] = [
  ['patio', 'Patio'], ['pileta', 'Pileta'], ['parrilla', 'Parrilla'], ['aire', 'Aire acondicionado'],
  ['pets', 'Acepta mascotas'], ['priv', 'Barrio privado'], ['credito', 'Apto crédito'], ['amob', 'Amoblado'],
];

export const parseJSON = <T,>(s: string | null | undefined, f: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : f;
  } catch {
    return f;
  }
};

/** Puntaje de calidad del aviso (0 a 100): fotos, datos completos, descripción y videos. */
export function quality(l: Pick<ListingRow, 'photos' | 'description' | 'm2' | 'calle' | 'media' | 'barrio' | 'price'>) {
  const photos = parseJSON<string[]>(l.photos, []).length;
  let q = Math.min(photos, 12) * 4; // hasta 48
  if ((l.description || '').length > 120) q += 15;
  else if ((l.description || '').length > 30) q += 7;
  if (l.m2 > 0) q += 8;
  if (l.calle) q += 7;
  if (l.barrio) q += 5;
  if (l.price > 0) q += 7;
  if (parseJSON<MediaLink[]>(l.media, []).length) q += 10;
  return Math.min(100, q);
}

export function qualityTips(l: ListingRow) {
  const tips: string[] = [];
  const photos = parseJSON<string[]>(l.photos, []).length;
  if (photos < 8) tips.push(`Sumá ${8 - photos} foto${8 - photos > 1 ? 's' : ''} más`);
  if ((l.description || '').length <= 120) tips.push('Escribí una descripción más completa');
  if (!parseJSON<MediaLink[]>(l.media, []).length) tips.push('Agregá un video o reel');
  if (!l.calle) tips.push('Poné la calle');
  return tips;
}

const hash = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

type Row = ListingRow & { b_name: string; b_slug: string; b_whatsapp: string | null; b_instagram: string | null; b_verified: number; b_matricula?: string | null; b_kind?: string; b_settings?: string | null; r_avg?: number | null; r_n?: number | null };

export function toProp(r: Row): Prop {
  const z = ZONES.find((x) => x.id === r.zona) ?? ZONES[0];
  const id = PUBLIC_OFFSET + r.id;
  const a = (id * 2.399) % 6.283;
  const d = 14 + ((id * 7) % 30);
  const f = parseJSON<Feats>(r.feats, {});
  const op = opFrom(r.op);
  // El sitio muestra venta en USD y alquiler en ARS; si cargaron en la otra moneda, se convierte al guardar.
  const tipo = isTipo(r.tipo) ? r.tipo : 'Casa';
  // Sin superficie (o con 1 m² en una vivienda) queda en 0: el sitio no la muestra ni calcula el precio por m².
  const m2 = tipoDef(tipo).group === 'vivienda' && r.m2 < MIN_M2 ? 0 : r.m2 || 0;
  const ratio = m2Ratio({ tipo, op, zona: z.id as ZoneId, price: r.price, m2 }) ?? 1;
  return {
    id, op, tipo, zona: z.id as ZoneId,
    barrio: r.barrio || z.barrios[0], calle: r.calle || '', price: r.price, exp: r.exp, m2, m2t: r.m2t > 1 ? r.m2t : m2,
    amb: r.amb, dorms: r.dorms, baths: r.baths, cochera: r.cochera, patio: !!f.patio, pileta: !!f.pileta, parrilla: !!f.parrilla,
    pets: !!f.pets, credito: !!f.credito, amob: !!f.amob, aire: !!f.aire, calef: r.calef || 'Gas natural', antig: r.antig,
    orient: normOrient(r.orient), piso: r.piso, priv: !!f.priv, inmos: [r.b_name],
    days: Math.max(0, Math.floor((now() - (r.published_at || r.created_at)) / 864e5)),
    drop: r.prev_price && r.prev_price > r.price ? r.prev_price - r.price : 0,
    country: regionBySlug(z.region)?.country.code ?? 'ar', province: regionBySlug(z.region)?.province.slug ?? 'mendoza', region: z.region, src: 1,
    x: Math.round(z.x + Math.cos(a) * d), y: Math.round(z.y + Math.sin(a) * d),
    sch: Math.round((0.45 + hash(id) * 0.5) * 100) / 100, park: Math.round((0.45 + hash(id + 99) * 0.5) * 100) / 100,
    pi: Math.max(0, Math.min(1, 0.5 + (1 - ratio) * 1.2)),
    media: parseJSON<MediaLink[]>(r.media, []), instagram: r.instagram || undefined,
    photos: ((wm) => parseJSON<string[]>(r.photos, []).map((u) => publicPhoto(u, wm)))(wmEffective(r.b_settings)),
    ...((pm) => (pm ? { photoMeta: pm } : {}))(metaInOrder(parseJSON<Record<string, PhotoMeta>>(r.photo_meta ?? null, {}), parseJSON<string[]>(r.photos, []))),
    title: r.title || undefined, description: r.description || undefined,
    business: { name: r.b_name, slug: r.b_slug, whatsapp: r.b_whatsapp, instagram: r.b_instagram, verified: !!r.b_verified, matricula: r.b_matricula ?? null, kind: r.b_kind },
    featured: !!(r.featured_until && r.featured_until > now()),
    attrs: parseJSON<Attrs>(r.attrs, {}),
    ...(r.bumped_at && r.bumped_at > (r.published_at || r.created_at) ? { fresh: Math.max(0, Math.floor((now() - r.bumped_at) / 864e5)) } : {}),
    ...(r.lat && r.lon ? { lat: r.lat, lon: r.lon } : {}),
    ...(r.r_n ? { rating: { avg: Math.round(Number(r.r_avg) * 10) / 10, n: Number(r.r_n) } } : {}),
  };
}

const SELECT = `SELECT l.*, b.name b_name, b.slug b_slug, b.whatsapp b_whatsapp, b.instagram b_instagram, b.verified b_verified, b.matricula b_matricula, b.kind b_kind, b.settings b_settings,
  (SELECT AVG(stars) FROM reviews WHERE listing_id = l.id AND status = 'publicada') r_avg,
  (SELECT COUNT(*) FROM reviews WHERE listing_id = l.id AND status = 'publicada') r_n
  FROM listings l JOIN businesses b ON b.id = l.business_id`;

export function publicProps(): Prop[] {
  try {
    const rows = db().prepare(`${SELECT} WHERE l.status IN ('activa','reservada') AND b.status = 'activo' ORDER BY MAX(COALESCE(l.bumped_at, 0), COALESCE(l.published_at, l.created_at)) DESC LIMIT 5000`).all() as unknown as Row[];
    const v = geoNow();
    return rows.map(toProp).filter((p) => geoShows(v, p));
  } catch (e) {
    console.error('[listings]', e);
    return [];
  }
}

export function publicPropById(publicId: number): Prop | null {
  if (publicId < PUBLIC_OFFSET) return null;
  const r = db().prepare(`${SELECT} WHERE l.id = ? AND l.status IN ('activa','reservada') AND b.status = 'activo'`).get(publicId - PUBLIC_OFFSET) as Row | undefined;
  return r ? toProp(r) : null;
}

export function businessProps(bizId: number): Prop[] {
  const rows = db().prepare(`${SELECT} WHERE l.business_id = ? AND l.status IN ('activa','reservada') ORDER BY l.published_at DESC`).all(bizId) as unknown as Row[];
  return rows.map(toProp);
}
