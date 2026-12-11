import { NextRequest } from 'next/server';
import { mpHandlePayment } from '@/lib/server/mp';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const body = (await req.json().catch(() => ({}))) as { type?: string; action?: string; data?: { id?: string | number } };
  const type = body.type ?? q.get('type') ?? q.get('topic');
  const id = String(body.data?.id ?? q.get('data.id') ?? q.get('id') ?? '');
  if (type !== 'payment' || !id) return new Response('ok');
  try {
    return new Response(await mpHandlePayment(id));
  } catch {
    return new Response('reintentar', { status: 500 });
  }
}
