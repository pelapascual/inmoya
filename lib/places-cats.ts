// Categorías de "qué querés tener cerca". Compartidas entre el servidor (datos de mapas) y Buscá tu casa.
export type PlaceCat = 'super' | 'farmacia' | 'hospital' | 'nafta' | 'escuela' | 'jardin' | 'facultad' | 'banco' | 'plaza' | 'gimnasio' | 'restaurante' | 'cafe' | 'dietetica' | 'veggie' | 'sintacc';

export const PLACE_CATS: { id: PlaceCat; name: string; plural: string; icon: string; color: string; osm: string[]; diet?: 'veg' | 'gf' }[] = [
  { id: 'super', name: 'Súper', plural: 'Súpers', icon: 'S', color: '#0B7A5E', osm: ['shop=supermarket'] },
  { id: 'farmacia', name: 'Farmacia', plural: 'Farmacias', icon: '+', color: '#16A34A', osm: ['amenity=pharmacy'] },
  { id: 'hospital', name: 'Hospital o clínica', plural: 'Hospitales y clínicas', icon: 'H', color: '#DC2626', osm: ['amenity=hospital', 'amenity=clinic'] },
  { id: 'escuela', name: 'Escuela', plural: 'Escuelas', icon: 'E', color: '#2563EB', osm: ['amenity=school'] },
  { id: 'jardin', name: 'Jardín de infantes', plural: 'Jardines', icon: 'J', color: '#DB2777', osm: ['amenity=kindergarten'] },
  { id: 'facultad', name: 'Facultad o instituto', plural: 'Facultades', icon: 'F', color: '#7C3AED', osm: ['amenity=university', 'amenity=college'] },
  { id: 'plaza', name: 'Plaza o parque', plural: 'Plazas y parques', icon: 'P', color: '#65A30D', osm: ['leisure=park'] },
  { id: 'gimnasio', name: 'Gimnasio o club', plural: 'Gimnasios y clubes', icon: 'G', color: '#EA580C', osm: ['leisure=fitness_centre', 'leisure=sports_centre'] },
  { id: 'restaurante', name: 'Restaurante', plural: 'Restaurantes', icon: 'R', color: '#B91C1C', osm: ['amenity=restaurant'] },
  { id: 'cafe', name: 'Café', plural: 'Cafés', icon: 'C', color: '#92400E', osm: ['amenity=cafe'] },
  { id: 'dietetica', name: 'Dietética', plural: 'Dietéticas', icon: 'D', color: '#4D7C0F', osm: ['shop=health_food'] },
  { id: 'veggie', name: 'Opciones veggie', plural: 'Lugares con opción vegetariana o vegana', icon: 'V', color: '#15803D', osm: [], diet: 'veg' },
  { id: 'sintacc', name: 'Opciones sin TACC', plural: 'Lugares con opción sin TACC', icon: 'T', color: '#CA8A04', osm: [], diet: 'gf' },
  { id: 'banco', name: 'Banco o cajero', plural: 'Bancos y cajeros', icon: '$', color: '#0F766E', osm: ['amenity=bank', 'amenity=atm'] },
  { id: 'nafta', name: 'Estación de servicio', plural: 'Estaciones de servicio', icon: 'N', color: '#475569', osm: ['amenity=fuel'] },
];
export const placeCat = (id: string) => PLACE_CATS.find((c) => c.id === id);

/** A qué categoría pertenece un lugar de OpenStreetMap según sus etiquetas. */
/** Dietas que informa el lugar (OpenStreetMap: diet:vegetarian, diet:vegan, diet:gluten_free). */
export function dietFromTags(t: Record<string, string | undefined>) {
  const yes = (k: string) => ['yes', 'only'].includes(t[k] ?? '');
  const d: string[] = [];
  if (yes('diet:vegetarian') || yes('diet:vegan')) d.push('veg');
  if (yes('diet:gluten_free') || yes('diet:celiac')) d.push('gf');
  return d.length ? d.join(',') : null;
}

export function catFromTags(t: Record<string, string | undefined>): PlaceCat | null {
  for (const c of PLACE_CATS) for (const kv of c.osm) {
    const [k, v] = kv.split('=');
    if (t[k] === v) return c.id;
  }
  return null;
}
