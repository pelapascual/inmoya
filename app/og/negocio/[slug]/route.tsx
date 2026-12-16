import { db } from '@/lib/server/db';
import { kindLabel } from '@/lib/plans';
import { ogCard } from '@/lib/server/og';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const b = db().prepare("SELECT id, name, kind, verified FROM businesses WHERE slug = ? AND status = 'activo' AND kind != 'gestion'").get((await params).slug) as { id: number; name: string; kind: string; verified: number } | undefined;
  if (!b) return new Response(null, { status: 404 });
  const n = (db().prepare("SELECT COUNT(*) n FROM listings WHERE business_id = ? AND status IN ('activa','reservada')").get(b.id) as { n: number }).n;
  return ogCard({ kicker: kindLabel(b.kind) + (b.verified ? ' · ✓ Verificada' : ''), title: b.name, sub: n ? `${n} ${n === 1 ? 'propiedad' : 'propiedades'} en inmoya` : 'En inmoya' });
}
