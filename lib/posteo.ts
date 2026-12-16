import { tipoDef } from './tipos';

// "Crear posteo": lo que necesitan la imagen y el texto para publicar una propiedad en Instagram.
// Se usa en el servidor (para dibujar la imagen) y en el panel (para armar el texto con hashtags).

export type PostFmt = 'feed' | 'historia';
export const POST_SIZE: Record<PostFmt, { w: number; h: number; label: string }> = {
  feed: { w: 1080, h: 1350, label: 'Posteo (4:5)' },
  historia: { w: 1080, h: 1920, label: 'Historia (9:16)' },
};

/** Colores de marca para elegir (el primero es el de inmoya). También se acepta cualquier #rrggbb. */
export const POST_COLORS = ['#17153b', '#0f3d3e', '#7a1f2b', '#1d4ed8', '#b45309', '#111111', '#f5efe6'];
export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

/** Texto oscuro o claro según el color de fondo. */
export function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#17153b' : '#ffffff';
}

/** "Chacras de Coria" en vez de "Chacras de Coria, Chacras"; "Palmares, Godoy Cruz". */
export const placeLine = (barrio: string, zona: string) =>
  !barrio ? zona : !zona || barrio.toLowerCase().includes(zona.toLowerCase()) ? barrio : `${barrio}, ${zona}`;

export interface PostData {
  op: 'venta' | 'alquiler' | 'temporario';
  tipo: string;
  /** "Casa de 3 dormitorios" */
  title: string;
  barrio: string;
  zona: string;
  /** "USD 150.000" o "$ 650.000/mes" */
  price: string;
  /** "180 m²", "3 dorm.", "2 baños", "Cochera" */
  facts: string[];
  /** "Pileta", "Parrilla", "Apto crédito"… */
  extras: string[];
  bizName: string;
  bizInstagram?: string | null;
  bizWhatsapp?: string | null;
}

const tag = (s: string) =>
  '#' +
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ª/g, '')
    .replace(/[^a-z0-9]/g, '');

export function postHashtags(d: PostData) {
  const td = tipoDef(d.tipo);
  const t = tag(td.short).slice(1);
  const op = d.op === 'venta' ? 'venta' : d.op === 'temporario' ? 'alquilertemporario' : 'alquiler';
  const list = [
    '#mendoza',
    tag(d.zona),
    d.barrio && d.barrio !== d.zona ? tag(d.barrio) : '',
    `#${t}en${op}`,
    `#${op}mendoza`,
    td.group === 'vivienda' || td.group === 'terreno' ? tag(td.plural) + (d.zona ? tag(d.zona).slice(1) : 'mendoza') : '',
    '#inmobiliariamendoza',
    '#propiedadesmendoza',
    d.extras.includes('Apto crédito') ? '#aptocredito' : '',
    d.extras.includes('Pileta') ? '#conpileta' : '',
    '#inmoya',
  ];
  return [...new Set(list.filter((h) => h.length > 2))];
}

/** Texto listo para pegar en Instagram. */
export function postCaption(d: PostData, o: { bioUrl?: string } = {}) {
  const lines = [
    `${d.op === 'venta' ? '🏡 EN VENTA' : d.op === 'temporario' ? '🌄 TEMPORARIO' : '🔑 EN ALQUILER'} · ${d.title}`,
    `📍 ${placeLine(d.barrio, d.zona)}`,
    `💲 ${d.price}`,
    '',
    ...(d.facts.length ? [`✔ ${d.facts.join(' · ')}`] : []),
    ...(d.extras.length ? [`✔ ${d.extras.join(' · ')}`] : []),
    '',
    d.bizWhatsapp ? '📲 Consultas por WhatsApp o mensaje directo.' : '📲 Consultas por mensaje directo.',
    o.bioUrl ? '👉 Todas las fotos y más propiedades en el link de la bio.' : '',
    '',
    postHashtags(d).join(' '),
  ];
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
