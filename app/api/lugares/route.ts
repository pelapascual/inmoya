import { mapSpots } from '@/lib/server/places';

// Lugares reales (OpenStreetMap y Dondi) para el mapa de Buscá tu casa.
export const dynamic = 'force-dynamic';

export function GET() {
  const spots = mapSpots();
  const any = Object.values(spots).some((l) => l.length);
  return Response.json({ real: any, spots }, { headers: { 'Cache-Control': 'public, max-age=600, s-maxage=3600' } });
}
