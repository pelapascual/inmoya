// Opiniones de inmoya (del sitio y del servicio, no de una propiedad).
// Las de cada propiedad son otra cosa: viven en `reviews` y alimentan "Mejor puntuadas".

/** Qué hizo la persona con inmoya. El id se guarda en la base; el texto es el que se muestra. */
export const DID: { id: string; label: string; icon: string }[] = [
  { id: 'compre', label: 'Compré', icon: '🔑' },
  { id: 'vendi', label: 'Vendí', icon: '🏷️' },
  { id: 'alquile', label: 'Alquilé', icon: '🏠' },
  { id: 'puse-alquiler', label: 'Puse en alquiler', icon: '📋' },
  { id: 'temporario', label: 'Me alojé en un temporario', icon: '🧳' },
  { id: 'publique-temporario', label: 'Publiqué un temporario', icon: '🛏️' },
  { id: 'inmobiliaria', label: 'Publico como inmobiliaria', icon: '🏢' },
  { id: 'gestion', label: 'Uso Gestión (alquileres)', icon: '🗂️' },
  { id: 'negocio', label: 'Tengo un servicio o comercio', icon: '🧰' },
  { id: 'busque', label: 'Estoy buscando', icon: '🔎' },
  { id: 'otro', label: 'Otra cosa', icon: '💬' },
];

export const didOf = (id: string) => DID.find((d) => d.id === id) ?? DID[DID.length - 1];

export type SiteReview = { id: number; stars: number; name: string; did: string; place: string | null; text: string; reply: string | null; ts: number; verified: number };

/** "Marzo 2026" */
export const monthYear = (ts: number) => {
  const s = new Date(ts).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
