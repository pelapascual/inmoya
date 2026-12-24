import { createAlert } from '@/lib/server/alerts';
import { NextRequest } from 'next/server';
import { addWatch, contactOf, removeWatch, watchesOf } from '@/lib/server/watches';
import { touchContact } from '@/lib/server/crm';
import { avisar } from '@/lib/server/avisos';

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
  // "También avisame de parecidas": una alerta de búsqueda armada con los datos de esa propiedad.
  const sim = b.similar as { query?: unknown; summary?: unknown } | undefined;
  const query = s(sim?.query, 600).replace(/^\?/, ''), summary = s(sim?.summary, 200);
  if (query && summary && (whatsapp || email)) {
    createAlert({ query, summary, name, whatsapp, email, source: 'ficha_parecidas', results: 0, sid: '', country: req.headers.get('cf-ipcountry'), city: req.headers.get('cf-ipcity') });
  }
  // Un aviso al equipo cuando alguien deja sus datos por primera vez (los favoritos que suma después se ven en el panel).
  if (!known) {
    avisar({
      kind: 'aviso_favorito', ref: `${tk.slice(0, 8)}-${listing}`,
      subject: `${name || 'Alguien'} tocó Avisame en una propiedad`,
      title: 'Alguien quiere que le avisen si baja una propiedad',
      intro: `${name || 'Sin nombre'}\nPropiedad ${listing}${summary ? `\nTambién parecidas: ${summary}` : ''}${whatsapp ? `\nWhatsApp: ${whatsapp}` : ''}${email ? `\nMail: ${email}` : ''}`,
      button: 'Ver la propiedad', path: `/propiedad/${listing}`,
    });
  }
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
