import 'server-only';
import { db } from './db';
import type { SiteReview } from '@/lib/opiniones';

const COLS = 'id, stars, name, did, place, text, reply, COALESCE(published_at, ts) ts, (user_id IS NOT NULL) verified';

/** Opiniones de inmoya ya aprobadas, las más nuevas primero. Nunca devuelve el contacto. */
export function siteReviews(opts: { did?: string; limit?: number } = {}): SiteReview[] {
  const where = opts.did ? 'AND did = ?' : '';
  return db().prepare(`SELECT ${COLS} FROM site_reviews WHERE status = 'publicada' ${where} ORDER BY COALESCE(published_at, ts) DESC LIMIT ?`)
    .all(...(opts.did ? [opts.did] : []), opts.limit ?? 200) as unknown as SiteReview[];
}

/** Promedio, cantidad y cuántas hay de cada "qué hizo" (solo las publicadas). */
export function siteReviewStats() {
  const t = db().prepare(`SELECT COUNT(*) n, AVG(stars) avg FROM site_reviews WHERE status = 'publicada'`).get() as { n: number; avg: number | null };
  const byDid = db().prepare(`SELECT did, COUNT(*) n FROM site_reviews WHERE status = 'publicada' GROUP BY did`).all() as { did: string; n: number }[];
  const byStars = db().prepare(`SELECT stars, COUNT(*) n FROM site_reviews WHERE status = 'publicada' GROUP BY stars`).all() as { stars: number; n: number }[];
  return { n: t.n, avg: t.avg ?? 0, byDid, byStars };
}
