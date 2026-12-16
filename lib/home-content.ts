import type { ZoneId } from './types';

// Textos de la portada. Se editan desde Super admin > Portada y textos; lo que no se toca usa estos valores.

export type Featured = { kind: string; zone: ZoneId; where: string; title: string; price: string; detail: string; by: string; link?: string; photo?: string };
export type Service = { title: string; text: string; cta: string; link?: string };

export type HomeContent = {
  hero: { title1: string; title2: string; lead: string; hello: string; hints: string[] };
  zonas: { title: string; sub: string };
  destacados: { show: boolean; title: string; note: string; items: Featured[] };
  novedades: { show: boolean; eyebrow: string; title: string };
  vistos: { show: boolean; title: string };
  puntuados: { show: boolean; title: string };
  /** Opiniones de inmoya (del sitio): las aprobadas, o una invitación a dejar la primera. */
  opiniones: { show: boolean; title: string };
  descubri: { show: boolean; title: string };
  negocios: { show: boolean; title: string };
  zonas2: { show: boolean; title: string };
  social: { instagram: string; show: boolean; posts: string[] };
  franquicia: { show: boolean; title: string; text: string };
  sumate: { show: boolean; title: string; text: string; inmoTitle: string; inmoText: string };
  inmos2: { show: boolean; title: string };
  /** Fila aparte con los alquileres temporarios: las demás filas no los muestran. */
  temporarios: { show: boolean; eyebrow: string; title: string };
  /** Orden de las filas de la portada (ids de HOME_SECTIONS). */
  orden: { ids: string[] };
  servicios: { show: boolean; eyebrow: string; title: string; sub: string; items: Service[] };
  inmos: { show: boolean; eyebrow: string; title: string; text: string; cta: string };
};

export const HOME_DEFAULT: HomeContent = {
  hero: {
    title1: 'Encontrá tu lugar,',
    title2: 'barrio por barrio.',
    lead: 'Todas las inmobiliarias en un solo lugar. Cada propiedad una sola vez, con el precio del barrio al lado y sin avisos pagos colados.',
    hello: 'Hola, soy Moya. Contame qué buscás y te lo encuentro.',
    hints: ['Casa con pileta en Chacras', 'Depto 2 dorm en Ciudad hasta 900 mil pesos', 'PH con patio en Maipú', 'Casa 3 dorm en Godoy Cruz'],
  },
  zonas: { title: 'Explorá por zona', sub: 'Propiedades en venta y precio promedio del m². Datos de ejemplo.' },
  destacados: {
    show: true,
    title: 'Destacados',
    note: 'Espacio pago y marcado. No cambia el orden de las búsquedas.',
    items: [
      { kind: 'Desarrollo · entrega 2027', zone: 'maipu', where: 'Russell, Maipú', title: 'Barrio cerrado de 24 casas', price: 'Desde USD 118.000', detail: '2 y 3 dormitorios · lotes de 300 m² · financiación en pesos', by: 'Desarrolladora de ejemplo' },
      { kind: 'Casa destacada', zone: 'chacras', where: 'Chacras de Coria', title: 'Casa quinta con pileta', price: 'USD 265.000', detail: '4 dormitorios · 280 m² cubiertos · 1.200 m² de terreno', by: 'Inmobiliaria de ejemplo' },
      { kind: 'Edificio nuevo', zone: 'ciudad', where: '5ª Sección, Ciudad', title: 'Departamentos a 2 cuadras del Parque', price: 'Desde USD 92.000', detail: 'Monoambientes y 2 ambientes · amenities · apto crédito', by: 'Desarrolladora de ejemplo' },
    ],
  },
  novedades: { show: true, eyebrow: 'Al día', title: 'Lo nuevo de esta semana' },
  vistos: { show: true, title: 'Lo más visto' },
  puntuados: { show: true, title: 'Mejor puntuadas' },
  opiniones: { show: true, title: 'Qué dicen de inmoya' },
  descubri: { show: true, title: 'Descubrí' },
  negocios: { show: true, title: 'Servicios y comercios' },
  zonas2: { show: true, title: 'Por zona' },
  social: { instagram: 'inmoya.arg', show: true, posts: [] },
  franquicia: { show: true, title: 'Llevá InmoYa a tu zona', text: 'Buscamos socios en cada ciudad y provincia. Te contamos las condiciones.' },
  inmos2: { show: true, title: 'Por inmobiliaria' },
  temporarios: { show: true, eyebrow: 'Por días o semanas', title: 'Alquileres temporarios' },
  sumate: { show: true, title: 'Sumá tu propiedad, tu negocio o tu servicio. Ya.', text: 'Publicás en minutos y te ve toda la gente que está buscando casa.', inmoTitle: '¿Tenés inmo? ¿Gestionás propiedades?', inmoText: 'Traé todas tus propiedades de tu sistema o de otros portales en un toque, y elegí el plan que te sirva.' },
  orden: { ids: ['destacados', 'nuevos', 'sumate', 'vistos', 'puntuados', 'zonas', 'inmos', 'descubri', 'negocios', 'opiniones', 'instagram', 'franquicia', 'temporarios'] },
  servicios: {
    show: true,
    eyebrow: 'Después de encontrar casa',
    title: 'Todo lo que viene después, en un lugar',
    sub: 'Servicios de empresas aliadas, con precios claros y reseñas de otros usuarios.',
    items: [
      { title: 'Crédito hipotecario', text: 'Compará tasas y requisitos de los bancos en un solo lugar.', cta: 'Comparar bancos' },
      { title: 'Garantía de alquiler', text: 'Seguro de caución para alquilar sin garante propietario.', cta: 'Cotizar garantía' },
      { title: 'Tasación online', text: 'Un valor de referencia con datos reales de tu barrio en minutos.', cta: 'Tasar mi propiedad' },
      { title: 'Mudanzas y fletes', text: 'Presupuestos de empresas con reseñas de otros usuarios.', cta: 'Pedir presupuestos' },
      { title: 'Escribanía', text: 'Escribanos matriculados para la firma, con honorarios claros.', cta: 'Ver escribanías' },
      { title: 'Reformas y arquitectos', text: 'Profesionales para refaccionar antes de mudarte.', cta: 'Buscar profesionales' },
    ],
  },
  inmos: {
    show: true,
    eyebrow: 'Para inmobiliarias',
    title: 'Publicá todas tus propiedades, desde $ 3.000 por aviso.',
    text: 'Conectás tu sistema o cargás a mano. Sumás tus videos, reels y recorridos 360 con un link. Recibís consultas con el perfil del interesado y ves estadísticas de cada aviso: visitas, desde dónde, cuánto tiempo y qué botones tocaron.',
    cta: 'Sumar mi negocio en 1 minuto',
  },
};

/** Filas de la portada que se pueden ordenar desde Portada y textos. */
export const HOME_SECTIONS: { id: string; label: string; last?: boolean }[] = [
  { id: 'destacados', label: 'Destacados' },
  { id: 'nuevos', label: 'Lo nuevo (incluye las que usaron refresh)' },
  { id: 'sumate', label: 'Banner Sumá lo tuyo (casa, negocio, servicio)' },
  { id: 'vistos', label: 'Lo más visto (últimos 30 días)' },
  { id: 'puntuados', label: 'Mejor puntuadas (sale cuando haya 3 con opiniones)' },
  { id: 'zonas', label: 'Por zona (pestañas por zona)' },
  { id: 'inmos', label: 'Por inmobiliaria (pestañas por inmobiliaria o dueño)' },
  { id: 'descubri', label: 'Descubrí (al azar, cambia en cada visita)' },
  { id: 'negocios', label: 'Servicios y comercios (lo último sumado)' },
  { id: 'opiniones', label: 'Opiniones de inmoya (las aprobadas; si no hay, invita a dejar la primera)' },
  { id: 'instagram', label: 'Instagram de InmoYa' },
  { id: 'franquicia', label: 'Banner Franquiciá InmoYa' },
  { id: 'temporarios', label: 'Alquileres temporarios (aparte, las demás filas no los muestran)', last: true },
];

/** Orden válido: lo guardado primero y, al final, cualquier fila nueva que no estuviera. */
export const homeOrder = (ids: string[] | undefined) => {
  const ok = HOME_SECTIONS.map((x) => x.id);
  const out = (ids ?? []).filter((x, i, a) => ok.includes(x) && a.indexOf(x) === i);
  // Una fila nueva que no estaba en lo guardado entra después de la que la precede de fábrica.
  // Las marcadas last (temporarios) entran al final de todo.
  for (const x of ok) {
    if (out.includes(x)) continue;
    if (HOME_SECTIONS.find((s) => s.id === x)?.last) { out.push(x); continue; }
    const prev = ok.slice(0, ok.indexOf(x)).reverse().find((y) => out.includes(y));
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, x);
  }
  return out;
};

/** Mezcla lo guardado con los valores de fábrica (sección por sección). */
export function mergeHome(saved: Partial<HomeContent> | null | undefined): HomeContent {
  const out = structuredClone(HOME_DEFAULT) as HomeContent;
  if (!saved) return out;
  for (const k of Object.keys(out) as (keyof HomeContent)[]) {
    const s = saved[k] as Record<string, unknown> | undefined;
    if (s && typeof s === 'object') Object.assign(out[k] as object, s);
  }
  return out;
}
