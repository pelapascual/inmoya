import { NextRequest } from 'next/server';
import { addWatch, contactOf, removeWatch, watchesOf } from '@/lib/server/watches';
import { touchContact } from '@/lib/server/crm';

// Favoritos con aviso: si la propiedad baja de precio, se reserva o vuelve a estar, le avisamos. Sin cuenta.
const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const recent = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || b.website) return new Response(null, { status: 204 });
  const listing = Number(b.listing);
  if (!Number.isInteger(listing) || listing <= 0) return new Response('Falta la propiedad', { status: 400 });
  const token = s(b.token, 40);
  // Ya dejó sus datos antes: sumamos el favorito sin volver a preguntar.
  const known = token ? contactOf(token) : undefined;
  const name = s(b.name, 80) || known?.name || '';
  const whatsapp = (s(b.whatsapp, 30) || known?.whatsapp || '').replace(/[^\d+]/g, '');
  const email = (s(b.email, 120) || known?.email || '').toLowerCase();
  if (!known) {
    if (!b.consent) return new Response('Necesitamos tu permiso para avisarte', { status: 400 });
    if (whatsapp.replace(/\D/g, '').length < 8 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return new Response('Dejanos un WhatsApp o un email', { status: 400 });
  }
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'x';
  const t = Date.now();
  const hits = (recent.get(ip) ?? []).filter((x) => t - x < 3600e3);
  if (hits.length >= 40) return new Response('Demasiados pedidos seguidos', { status: 429 });
  recent.set(ip, [...hits, t]);
  const tk = addWatch({ token: known ? token : undefined, listing, name, whatsapp, email });
  if (!known) touchContact({ name, whatsapp, email, source: 'favorito', consent: true, city: req.headers.get('cf-ipcity') });
  return Response.json({ token: tk });
}

export async function DELETE(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { token?: string; listing?: number } | null;
  if (b?.token && b.listing) removeWatch(String(b.token), Number(b.listing));
  return new Response(null, { status: 204 });
}

export async function PUT(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as { tokens?: string[] } | null;
  return Response.json(watchesOf(Array.isArray(b?.tokens) ? b!.tokens.map(String) : []));
}
