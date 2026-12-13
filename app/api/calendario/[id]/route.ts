import { exportIcs } from '@/lib/server/ical';

// /api/calendario/123.ics → calendario de ocupación del temporario, para importar en Airbnb, Booking o Google Calendar.
export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ics = exportIcs(Number(id.replace(/\.ics$/, '')) || 0);
  if (!ics) return new Response('No encontrado', { status: 404 });
  return new Response(ics, { headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': `inline; filename="inmoya-${id.replace(/\.ics$/, '')}.ics"` } });
}
