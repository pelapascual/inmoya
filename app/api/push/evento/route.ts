import { NextRequest } from 'next/server';
import { trackEvent } from '@/lib/server/push';

// El service worker avisa cuando una notificación llegó o se abrió (para las estadísticas de cada envío).
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { id?: unknown; t?: unknown } | null;
  if (typeof b?.id === 'string' && typeof b.t === 'string') trackEvent(b.id.slice(0, 20), b.t.slice(0, 20));
  return new Response(null, { status: 204 });
}
