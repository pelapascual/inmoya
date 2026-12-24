import { NextRequest } from 'next/server';
import { now } from '@/lib/server/db';
import { alertId, createAlert } from '@/lib/server/alerts';
import { touchContact } from '@/lib/server/crm';
import { avisar } from '@/lib/server/avisos';

// Alta de una alerta de búsqueda desde el buscador. Pide consentimiento explícito (Ley 25.326).
const recent = new Map<string, number[]>();

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || b.website) return new Response(null, { status: 204 });
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const name = s(b.name, 80);
  const whatsapp = s(b.whatsapp, 30).replace(/[^\d+]/g, '');
  const email = s(b.email, 120).toLowerCase();
  const query = s(b.query, 600).replace(/^\?/, '');
  const summary = s(b.summary, 200);
  if (!b.consent) return new Response('Necesitamos tu permiso para avisarte', { status: 400 });
  if (whatsapp.replace(/\D/g, '').length < 8 && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return new Response('Dejanos un WhatsApp o un email', { status: 400 });
  if (!query || !summary) return new Response('Falta la búsqueda', { status: 400 });
  const ip = req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'x';
  const t = now();
  const hits = (recent.get(ip) ?? []).filter((x) => t - x < 3600e3);
  if (hits.length >= 8) return new Response('Demasiadas alertas seguidas', { status: 429 });
  recent.set(ip, [...hits, t]);
  const token = createAlert({
    query, summary, name, whatsapp, email, source: s(b.source, 30) || 'buscador', results: Math.max(0, Number(b.results) || 0), sid: s(b.sid, 40),
    country: req.headers.get('cf-ipcountry'), city: req.headers.get('cf-ipcity'),
  });
  touchContact({ name, whatsapp, email, source: 'alerta', consent: true, city: req.headers.get('cf-ipcity') });
  avisar({
    kind: 'aviso_alerta', ref: String(alertId(token)),
    subject: `${name || 'Alguien'} tocó Avisame`,
    title: 'Alguien quiere que le avisen',
    intro: `${name || 'Sin nombre'}\nBusca: ${summary}${whatsapp ? `\nWhatsApp: ${whatsapp}` : ''}${email ? `\nMail: ${email}` : ''}`,
    button: 'Ver las alertas', path: '/admin/alertas?tab=todas',
  });
  return Response.json({ token });
}
