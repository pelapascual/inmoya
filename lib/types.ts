import type { PhotoMeta } from './gallery';
export type Op = 'venta' | 'alquiler' | 'temporario';
export type Tipo = 'Casa' | 'Depto' | 'PH' | 'Quinta' | 'Terreno' | 'Finca' | 'Estancia' | 'Local' | 'Oficina' | 'Fondo' | 'Galpon' | 'Industria' | 'Hangar' | 'Consultorio' | 'Bodega' | 'Hotel' | 'Edificio' | 'Cochera';
export type ZoneId = 'ciudad' | 'gc' | 'guay' | 'lasheras' | 'maipu' | 'chacras' | 'lujan' | 'nvacba' | 'cerro' | 'brc' | 'llao';
export type Currency = 'USD' | 'ARS';

/** Video, reel, post o recorrido 360 alojado afuera (YouTube, Instagram, Vimeo, TikTok, Matterport...). */
export interface MediaLink {
  url: string;
  title?: string;
}

export interface RawProp {
  id: number;
  op: Op;
  tipo: Tipo;
  zona: ZoneId;
  barrio: string;
  calle: string;
  price: number;
  exp: number;
  m2: number;
  m2t: number;
  amb: number;
  dorms: number;
  baths: number;
  cochera: number;
  patio: boolean;
  pileta: boolean;
  parrilla: boolean;
  pets: boolean;
  credito: boolean;
  amob: boolean;
  aire: boolean;
  calef: string;
  antig: number;
  orient: string;
  piso: number;
  priv: boolean;
  inmos: string[];
  days: number;
  drop: number;
  /** Datos propios del tipo (hectáreas, riego, altura de galpón, rubro...). */
  attrs?: Record<string, string | number | boolean>;
}

export interface Prop extends RawProp {
  /** Promedio de reseñas publicadas (solo avisos reales). */
  rating?: { avg: number; n: number };
  country: string;
  province: string;
  region: string;
  /** Posición en el mapa esquemático (viewBox 80 0 460 440). */
  x: number;
  y: number;
  /** Cantidad de inmobiliarias que la publican. */
  src: number;
  /** 0..1: cercanía a escuelas, plazas y "precio vs barrio" (más alto = más barato). */
  sch: number;
  park: number;
  pi: number;
  /** Links externos: nunca se guardan en nuestro almacenamiento. */
  media: MediaLink[];
  instagram?: string;
  /** Solo en propiedades reales cargadas por un negocio. */
  photos?: string[];
  /** Datos de cada foto, en el mismo orden que photos: portada y espacio (ver lib/gallery.ts). */
  photoMeta?: PhotoMeta[];
  title?: string;
  description?: string;
  /** Ubicación real (si la dirección se pudo ubicar en el mapa). */
  lat?: number;
  lon?: number;
  business?: { name: string; slug: string; whatsapp?: string | null; instagram?: string | null; verified?: boolean; matricula?: string | null; kind?: string };
  featured?: boolean;
  /** Días desde el último refresh ("subir al principio"); solo si se subió después de publicarse. Ordena "Más nuevas". */
  fresh?: number;
}

export interface Zone {
  id: ZoneId;
  /** Slug de la región (ver lib/geo.ts). */
  region: string;
  name: string;
  x: number;
  y: number;
  barrios: string[];
  blurb: string;
}
