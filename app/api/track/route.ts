import { NextRequest } from 'next/server';
import { db } from '@/lib/server/db';
import { PUBLIC_OFFSET } from '@/lib/server/listings';

// Recibe los eventos de medición y los guarda agregables por propiedad, negocio, lugar, canal y dispositivo.
// Nunca se guarda la IP ni nada que identifique a la persona.
type Ev = { t?: unknown; ts?: unknown; path?: unknown; prop?: unknown; data?: Record<string, unknown> };

const str = (v: unknown, max = 120) => (typeof v === 'string' ? v.slice(0, max) : null);
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

const UTM: Record<string, string> = { whatsapp: 'WhatsApp', facebook: 'Facebook', x: 'X', email: 'Mail', copia: 'Link copiado', nativo: 'Menú del celu', instagram: 'Instagram' };
function channel(ref: string | null, host: string | null, utm?: string | null) {
  if (utm) {
    const [src, med] = utm.split('|');
    const name = UTM[src.toLowerCase()] || src;
    return med === 'compartir' ? `Compartido · ${name}` : name;
  }
  if (!ref) return 'Directo';
  try {
    const h = new URL(ref).hostname.replace(/^www\./, '');
    if (host && h === host.replace(/^www\./, '').split(':')[0]) return null; // navegación interna
    if (/google\./.test(h)) return 'Google';
    if (/instagram/.test(h)) return 'Instagram';
    if (/facebook|fb\.|messenger/.test(h)) return 'Facebook';
    if (/whatsapp|wa\.me/.test(h)) return 'WhatsApp';
    if (/bing|yahoo|duckduckgo/.test(h)) return 'Otros buscadores';
    if (/t\.co|twitter|x\.com/.test(h)) return 'X';
    if (/tiktok/.test(h)) return 'TikTok';
    return h;
  } catch {
    return 'Directo';
  }
}

const bizCache = new Map<number, number | null>();
function bizOf(publicId: number | null) {
  if (!publicId || publicId < PUBLIC_OFFSET) return null;
  if (bizCache.has(publicId)) return bizCache.get(publicId)!;
  const r = db().prepare('SELECT business_id FROM listings WHERE id = ?').get(publicId - PUBLIC_OFFSET) as { business_id: number } | undefined;
  const v = r?.business_id ?? null;
  if (bizCache.size > 5000) bizCache.clear();
  bizCache.set(publicId, v);
  return v;
}

let lastCleanup = 0;

export async function POST(req: NextRequest) {
  let body: { sid?: unknown; ref?: unknown; utm?: unknown; events?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!Array.isArray(body.events) || body.events.length > 200) return new Response(null, { status: 400 });

  const h = req.headers;
  if (/bot|crawl|spider|lighthouse|headless/i.test(h.get('user-agent') ?? '')) return new Response(null, { status: 204 });
  // Ubicación aproximada: encabezados de Cloudflare (Managed Transforms > "Add visitor location headers"), Vercel o proxy propio.
  const pick = (...ks: string[]) => {
    for (const k of ks) {
      const v = h.get(k);
      if (v && v !== 'XX') return decodeURIComponent(v).slice(0, 60);
    }
    return null;
  };
  const country = pick('cf-ipcountry', 'x-vercel-ip-country', 'x-geo-country');
  const region = pick('cf-region', 'x-vercel-ip-country-region', 'x-geo-region');
  const city = pick('cf-ipcity', 'x-vercel-ip-city', 'x-geo-city');
  const ua = h.get('user-agent') ?? '';
  const device = /ipad|tablet/i.test(ua) ? 'Tablet' : /mobile|android|iphone/i.test(ua) ? 'Celular' : 'Computadora';
  const sid = str(body.sid, 40);
  const src = channel(str(body.ref, 300), h.get('x-forwarded-host') ?? h.get('host'), str(body.utm, 60));

  try {
    const ins = db().prepare(
      'INSERT INTO events (ts, sid, type, name, path, prop_id, business_id, country, region, city, device, source, ms, scroll) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    );
    const t0 = Date.now();
    db().exec('BEGIN');
    for (const e of body.events as Ev[]) {
      const type = str(e.t, 30);
      if (!type) continue;
      const prop = int(e.prop);
      const d = e.data ?? {};
      const ts = int(e.ts);
      ins.run(
        ts && Math.abs(ts - t0) < 864e5 ? ts : t0, sid, type, str(d.name, 60) ?? str(d.label, 60) ?? str(d.text, 60) ?? str(d.q, 60) ?? str(d.zone, 30), str(e.path, 200), prop, bizOf(prop),
        country, region, city, device, type === 'pageview' ? src : null, int(d.ms), int(d.scroll),
      );
    }
    db().exec('COMMIT');
    if (t0 - lastCleanup > 864e5) {
      lastCleanup = t0;
      db().prepare('DELETE FROM events WHERE ts < ?').run(t0 - 400 * 864e5); // se guardan 13 meses
    }
  } catch (err) {
    try {
      db().exec('ROLLBACK');
    } catch {}
    console.error('[track]', err);
  }
  return new Response(null, { status: 204 });
}
