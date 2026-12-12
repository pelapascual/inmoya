import { NextRequest } from 'next/server';
import { db, now } from '@/lib/server/db';
import { PUBLIC_OFFSET } from '@/lib/server/listings';
import { touchContact } from '@/lib/server/crm';

// Consulta de un interesado desde la ficha. Llega a la bandeja del negocio en su panel.
const recent = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || b.website) return new Response(null, { status: 204 }); // trampa para bots
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const name = s(b.name, 80), contact = s(b.contact, 120), message = s(b.message, 1000);
  const prop = Number(b.prop);
  if (!name || !contact || !(prop >= PUBLIC_OFFSET)) return new Response('Faltan datos', { status: 400 });
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'x';
  const t = now();
  const hits = (recent.get(ip) ?? []).filter((x) => t - x < 3600e3);
  if (hits.length >= 10) return new Response('Demasiadas consultas', { status: 429 });
  recent.set(ip, [...hits, t]);
  const l = db().prepare("SELECT id, business_id FROM listings WHERE id = ? AND status IN ('activa','reservada')").get(prop - PUBLIC_OFFSET) as
    | { id: number; business_id: number }
    | undefined;
  if (!l) return new Response('No existe', { status: 404 });
  db().prepare('INSERT INTO leads (business_id, listing_id, name, contact, message, ts) VALUES (?,?,?,?,?,?)').run(l.business_id, l.id, name, contact, message, t);
  touchContact({ name, contact, source: 'consulta', city: req.headers.get('cf-ipcity') });
  return new Response(null, { status: 204 });
}
