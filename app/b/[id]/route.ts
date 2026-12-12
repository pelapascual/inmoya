import { NextRequest } from 'next/server';
import { db } from '@/lib/server/db';
import { track } from '@/lib/server/banners';

// Clic en un banner: se cuenta y se manda a la persona al link del anunciante.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const b = Number.isInteger(id) ? (db().prepare('SELECT link FROM banners WHERE id = ?').get(id) as { link: string } | undefined) : undefined;
  if (!b) return new Response(null, { status: 302, headers: { Location: '/' } });
  if (!/bot|crawl|spider|preview/i.test(req.headers.get('user-agent') || '')) track([id], req.nextUrl.searchParams.get('s') || '', 'clicks');
  return new Response(null, { status: 302, headers: { Location: b.link, 'Cache-Control': 'no-store' } });
}
