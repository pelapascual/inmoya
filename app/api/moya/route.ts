import { getSetting } from '@/lib/server/db';
import { mergeMoya, type MoyaCfg } from '@/lib/moya';

// Lo que le enseñaron a Moya desde el super admin (lo lee el chat cuando se abre).
export const dynamic = 'force-dynamic';
export function GET() {
  const cfg = mergeMoya(getSetting<Partial<MoyaCfg> | null>('moya', null));
  return Response.json(cfg, { headers: { 'Cache-Control': 'public, max-age=60' } });
}
