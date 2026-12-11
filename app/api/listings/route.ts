import { publicProps } from '@/lib/server/listings';

export const dynamic = 'force-dynamic';

// Propiedades reales publicadas (las de ejemplo ya vienen dentro del sitio).
export function GET() {
  return Response.json(publicProps(), { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60, stale-while-revalidate=300' } });
}
