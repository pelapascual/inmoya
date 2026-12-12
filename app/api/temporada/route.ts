import { activeSeason } from '@/lib/server/seasons';

// La temporada vigente (para vestir el sitio). Se cachea 5 minutos.
export const dynamic = 'force-dynamic';
export function GET() {
  const s = activeSeason();
  return Response.json(s ? { id: s.id, emoji: s.emoji, bar: s.bar, link: s.link, cta: s.cta, accent: s.accent, accent2: s.accent2, decos: s.decos } : null, {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
