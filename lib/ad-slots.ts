// Espacios de publicidad del sitio. Se comparten entre el servidor (elegir qué banner va) y el navegador (mostrarlo).
export type SlotId = 'barra' | 'home_hero' | 'home_mid' | 'buscar_top' | 'buscar_lista' | 'buscar_lateral' | 'ficha' | 'btc';
export type Shape = 'wide' | 'card' | 'bar';

export const SLOTS: { id: SlotId; name: string; where: string; shape: Shape; price: number; max: number; size: string }[] = [
  { id: 'home_hero', name: 'Portada, arriba', where: 'Debajo del mapa, lo primero que se ve al entrar', shape: 'wide', price: 60000, max: 4, size: '1600 × 300 px (celu 800 × 800)' },
  { id: 'home_mid', name: 'Portada, al medio', where: 'Entre los destacados y los servicios', shape: 'wide', price: 35000, max: 4, size: '1600 × 300 px (celu 800 × 800)' },
  { id: 'buscar_top', name: 'Buscador, arriba', where: 'Arriba de los resultados, según lo que busca la persona', shape: 'wide', price: 45000, max: 4, size: '1600 × 300 px (celu 800 × 800)' },
  { id: 'buscar_lista', name: 'Buscador, entre resultados', where: 'Una tarjeta cada 9 propiedades, marcada como publicidad', shape: 'card', price: 30000, max: 6, size: '800 × 800 px' },
  { id: 'buscar_lateral', name: 'Buscador, costado', where: 'Columna derecha del buscador', shape: 'card', price: 25000, max: 4, size: '800 × 800 px' },
  { id: 'ficha', name: 'Ficha de propiedad', where: 'Debajo de cada propiedad (o de propiedades puntuales)', shape: 'wide', price: 30000, max: 6, size: '1600 × 300 px (celu 800 × 800)' },
  { id: 'btc', name: 'Buscá tu casa', where: 'En los resultados por match', shape: 'wide', price: 25000, max: 4, size: '1600 × 300 px (celu 800 × 800)' },
  { id: 'barra', name: 'Barra de anuncio', where: 'Franja de texto arriba de todo el sitio', shape: 'bar', price: 20000, max: 3, size: 'Solo texto, hasta 120 letras' },
];
export const slotById = (id: string) => SLOTS.find((s) => s.id === id);

/** Segmentación. Vacío = sin filtro (se muestra a todos). */
export type Target = { zonas?: string[]; ops?: string[]; tipos?: string[]; props?: number[]; device?: 'todos' | 'celu' | 'compu'; hours?: [number, number] | null };

export type PublicBanner = {
  id: number; kind: 'imagen' | 'texto'; image: string | null; image_m: string | null; title: string | null; text: string | null;
  cta: string | null; advertiser: string; color: string | null; cap: number; ext: boolean;
};
