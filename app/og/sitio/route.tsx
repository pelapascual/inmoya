import { ogCard } from '@/lib/server/og';

export async function GET() {
  return ogCard({ kicker: 'Gran Mendoza', title: 'Buscá tu casa: todas las propiedades en un solo lugar', sub: 'Comprar · Alquilar · Buscá tu casa' });
}
