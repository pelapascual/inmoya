// Galería de fotos de las fichas (propiedades, negocios y servicios).
//
// Hoy todas las fotos van juntas. La estructura ya está lista para separarlas por ambiente, como Airbnb:
// cada foto puede llevar un `space` y, si hay varios del mismo tipo, un número `n`
// (Dormitorio 1, Dormitorio 2, Baño 1, Living, Cochera…). La galería las agrupa sola.
// En la base se guarda en listings.photo_meta como { "/media/12/abc": { "space": "dormitorio", "n": 2 } },
// con la foto como clave para que no se desarme al reordenarlas.

export const ESPACIOS = [
  { id: 'fachada', name: 'Fachada y frente' },
  { id: 'living', name: 'Living' },
  { id: 'comedor', name: 'Comedor' },
  { id: 'cocina', name: 'Cocina' },
  { id: 'dormitorio', name: 'Dormitorio' },
  { id: 'bano', name: 'Baño' },
  { id: 'lavadero', name: 'Lavadero' },
  { id: 'patio', name: 'Patio y jardín' },
  { id: 'pileta', name: 'Pileta' },
  { id: 'quincho', name: 'Quincho y parrilla' },
  { id: 'cochera', name: 'Cochera' },
  { id: 'vista', name: 'Vistas' },
  { id: 'salon', name: 'Salón o local' },
  { id: 'deposito', name: 'Depósito' },
  { id: 'amenities', name: 'Amenities' },
  { id: 'plano', name: 'Planos' },
  { id: 'otros', name: 'Otros' },
] as const;

export type EspacioId = (typeof ESPACIOS)[number]['id'];
export const isEspacio = (s: unknown): s is EspacioId => ESPACIOS.some((e) => e.id === s);
export const espacioName = (id: EspacioId, n?: number) => (ESPACIOS.find((e) => e.id === id)?.name ?? 'Otros') + (n ? ' ' + n : '');
const cleanN = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 50 ? n : undefined);

/** Datos opcionales de cada foto. */
export interface PhotoMeta {
  /** Marcada como portada por quien publica: va arriba de la ficha (hasta MAX_PORTADA). */
  cover?: boolean;
  space?: EspacioId;
  /** Número del ambiente cuando hay varios iguales: Dormitorio 1, Dormitorio 2… */
  n?: number;
  /** Epígrafe corto ("Cocina integrada con isla"). */
  caption?: string;
}

export interface GalleryPhoto {
  /** Ruta base de la foto: se le suma -800.webp o -1600.webp. */
  src: string;
  alt: string;
  cover?: boolean;
  space?: EspacioId;
  n?: number;
  caption?: string;
}

/** Cuántas fotos entran arriba de la ficha: una grande y cuatro chicas. */
export const MAX_PORTADA = 5;

/** Arma la lista de fotos de la galería. `meta` va en el mismo orden que `photos`. */
export function galleryPhotos(photos: string[] | undefined, meta: PhotoMeta[] | undefined, title: string): GalleryPhoto[] {
  return (photos ?? []).map((src, i) => {
    const m = meta?.[i];
    const space = m?.space && isEspacio(m.space) ? m.space : undefined;
    const n = space ? cleanN(m?.n) : undefined;
    return {
      src,
      alt: [title, space ? espacioName(space, n) : '', m?.caption ?? '', `foto ${i + 1}`].filter(Boolean).join(' · '),
      ...(m?.cover ? { cover: true } : {}),
      ...(space ? { space } : {}),
      ...(n ? { n } : {}),
      ...(m?.caption ? { caption: m.caption } : {}),
    };
  });
}

/** Las fotos de arriba de la ficha: las marcadas como portada; si no marcaron ninguna, la primera. */
export function portada(items: GalleryPhoto[]) {
  const all = items.map((photo, index) => ({ photo, index }));
  const marked = all.filter((x) => x.photo.cover);
  return (marked.length ? marked : all.slice(0, 1)).slice(0, MAX_PORTADA);
}

/** Portadas primero (en su orden) y después el resto: así la foto principal de tarjetas y redes es la primera portada. */
export function coversFirst<T>(photos: T[], isCover: (p: T) => boolean): T[] {
  return [...photos.filter(isCover), ...photos.filter((p) => !isCover(p))];
}

/** Limpia lo que llega del formulario: solo fotos que existen y campos conocidos. */
export function cleanPhotoMeta(raw: unknown, photos: string[]): Record<string, PhotoMeta> {
  const out: Record<string, PhotoMeta> = {};
  if (!raw || typeof raw !== 'object') return out;
  let covers = 0;
  for (const u of photos) {
    const m = (raw as Record<string, PhotoMeta>)[u];
    if (!m || typeof m !== 'object') continue;
    const v: PhotoMeta = {};
    if (m.cover === true && covers < MAX_PORTADA) { v.cover = true; covers++; }
    if (isEspacio(m.space)) { v.space = m.space; if (cleanN(m.n)) v.n = cleanN(m.n); }
    if (typeof m.caption === 'string' && m.caption.trim()) v.caption = m.caption.trim().slice(0, 120);
    if (Object.keys(v).length) out[u] = v;
  }
  return out;
}

/**
 * Agrupa por ambiente en el orden de ESPACIOS y, dentro de cada uno, por número (Dormitorio 1, Dormitorio 2…).
 * Si ninguna foto tiene ambiente devuelve un solo grupo sin nombre (la galería entonces no muestra títulos).
 * Las fotos sin ambiente van al final, en "Otros".
 */
export function groupBySpace(items: GalleryPhoto[]): { key: string; space: EspacioId | null; n?: number; name: string; items: { photo: GalleryPhoto; index: number }[] }[] {
  const withIdx = items.map((photo, index) => ({ photo, index }));
  if (!items.some((x) => x.space)) return [{ key: 'todas', space: null, name: '', items: withIdx }];
  return ESPACIOS.flatMap((e) => {
    const mine = withIdx.filter((x) => (x.photo.space ?? 'otros') === e.id);
    const nums = [...new Set(mine.map((x) => x.photo.n ?? 0))].sort((a, b) => a - b);
    return nums.map((n) => ({
      key: e.id + (n || ''),
      space: e.id as EspacioId,
      ...(n ? { n } : {}),
      name: espacioName(e.id, n || undefined),
      items: mine.filter((x) => (x.photo.n ?? 0) === n),
    }));
  }).filter((g) => g.items.length);
}

/** Pasa lo guardado en la base (clave = foto) al orden de las fotos. Devuelve undefined si no hay nada. */
export function metaInOrder(raw: Record<string, PhotoMeta> | null | undefined, photos: string[]): PhotoMeta[] | undefined {
  if (!raw || !Object.keys(raw).length) return undefined;
  return photos.map((u) => {
    const m = raw[u];
    return m ? { ...(m.cover === true ? { cover: true } : {}), ...(isEspacio(m.space) ? { space: m.space, ...(cleanN(m.n) ? { n: cleanN(m.n) } : {}) } : {}), ...(typeof m.caption === 'string' ? { caption: m.caption.slice(0, 120) } : {}) } : {};
  });
}
