import { NextRequest } from 'next/server';

// Recibe los eventos de medición. Por ahora los deja en el log del servidor;
// cuando conectemos la base, acá se guardan en la tabla "events" (por propiedad y por inmobiliaria).
export async function POST(req: NextRequest) {
  let body: { sid?: string; ref?: string | null; vw?: number; events?: unknown[] };
  try {
    body = await req.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!Array.isArray(body.events) || body.events.length > 200) return new Response(null, { status: 400 });

  const h = req.headers;
  // En Vercel estos encabezados traen la ubicación aproximada del visitante. No guardamos la IP.
  const geo = {
    country: h.get('x-vercel-ip-country'),
    region: h.get('x-vercel-ip-country-region'),
    city: h.get('x-vercel-ip-city') ? decodeURIComponent(h.get('x-vercel-ip-city')!) : null,
  };
  const ua = h.get('user-agent') ?? '';
  const device = /mobile|android|iphone/i.test(ua) ? 'celular' : /ipad|tablet/i.test(ua) ? 'tablet' : 'compu';

  const record = { sid: body.sid, ref: body.ref, vw: body.vw, device, geo, events: body.events };
  if (process.env.NODE_ENV !== 'production' || process.env.TRACK_LOG === '1') {
    console.log('[track]', JSON.stringify(record));
  }
  // TODO: insertar en la base (Supabase) cuando esté conectada.
  return new Response(null, { status: 204 });
}
