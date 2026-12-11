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
  // Ubicación aproximada del visitante, sin guardar la IP. Se toma de los encabezados que agrega
  // Cloudflare (activar "Add visitor location headers" en Rules > Managed Transforms, gratis),
  // o de Vercel si algún día se usa, o del proxy propio (X-Geo-*).
  const pick = (...ks: string[]) => {
    for (const k of ks) {
      const v = h.get(k);
      if (v) return decodeURIComponent(v);
    }
    return null;
  };
  const geo = {
    country: pick('cf-ipcountry', 'x-vercel-ip-country', 'x-geo-country'),
    region: pick('cf-region', 'x-vercel-ip-country-region', 'x-geo-region'),
    city: pick('cf-ipcity', 'x-vercel-ip-city', 'x-geo-city'),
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
