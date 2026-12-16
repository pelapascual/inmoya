import { db } from '@/lib/server/db';
import { PUBLIC_OFFSET } from '@/lib/server/listings';

// Reseñas publicadas de una propiedad (para la ficha). Nunca devuelve el contacto.
export const dynamic = 'force-dynamic';
export function GET(req: Request) {
  const id = Number(new URL(req.url).searchParams.get('id')) - PUBLIC_OFFSET;
  if (!(id > 0)) return Response.json([]);
  const rows = db().prepare(`SELECT id, stars, name, text, reply, ts FROM reviews WHERE listing_id = ? AND status = 'publicada' ORDER BY ts DESC LIMIT 50`).all(id);
  return Response.json(rows, { headers: { 'Cache-Control': 'no-store' } });
}
