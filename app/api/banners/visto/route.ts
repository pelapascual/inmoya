import { NextRequest } from 'next/server';
import { track } from '@/lib/server/banners';

// Cuenta una impresión cuando el banner se vio de verdad (al menos la mitad en pantalla).
const BOT = /bot|crawl|spider|preview|lighthouse|headless/i;

export async function POST(req: NextRequest) {
  if (BOT.test(req.headers.get('user-agent') || '')) return new Response(null, { status: 204 });
  try {
    const b = (await req.json()) as { ids?: unknown; slot?: unknown };
    if (Array.isArray(b.ids) && typeof b.slot === 'string') track(b.ids.map(Number), b.slot, 'views');
  } catch {}
  return new Response(null, { status: 204 });
}
