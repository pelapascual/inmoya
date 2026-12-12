import { getAhora } from '@/lib/server/ahora';

// Clima, pronóstico y dólar del momento para la franja "Ahora en Mendoza" de la portada.
export const dynamic = 'force-dynamic';
export async function GET() {
  const a = await getAhora();
  return Response.json(a, { headers: { 'Cache-Control': 'public, max-age=120, stale-while-revalidate=600' } });
}
