import { NextRequest } from 'next/server';
import { db } from '@/lib/server/db';
import { matchNew, unsubscribe } from '@/lib/server/alerts';
import { PUBLIC_OFFSET } from '@/lib/server/listings';

// "Mis alertas" sin cuenta: el navegador guarda los códigos de las alertas que creó.
const clean = (a: unknown) => (Array.isArray(a) ? a : []).filter((t): t is string => typeof t === 'string' && /^[\w-]{10,40}$/.test(t)).slice(0, 30);

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { tokens?: unknown; baja?: unknown };
  if (typeof b.baja === 'string') unsubscribe(b.baja.slice(0, 40));
  const tokens = clean(b.tokens);
  if (!tokens.length) return Response.json([]);
  matchNew();
  const rows = db().prepare(
    `SELECT id, token, summary, query, status, hits, created_at FROM alerts WHERE token IN (${tokens.map(() => '?').join(',')}) ORDER BY created_at DESC`,
  ).all(...tokens) as { id: number; token: string; summary: string; query: string; status: string; hits: number; created_at: number }[];
  const hits = db().prepare(
    "SELECT l.id, l.title, l.tipo, l.barrio FROM alert_hits h JOIN listings l ON l.id = h.listing_id WHERE h.alert_id = ? AND l.status IN ('activa','reservada') ORDER BY h.ts DESC LIMIT 6",
  );
  return Response.json(rows.map((r) => ({
    token: r.token, summary: r.summary, query: r.query, status: r.status, created_at: r.created_at,
    matches: (hits.all(r.id) as { id: number; title: string | null; tipo: string; barrio: string | null }[]).map((m) => ({ id: PUBLIC_OFFSET + m.id, name: m.title || `${m.tipo}${m.barrio ? ' en ' + m.barrio : ''}` })),
  })));
}
