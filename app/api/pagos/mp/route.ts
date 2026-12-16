import { NextRequest } from 'next/server';
import { mpHandleAuthorizedPayment, mpHandlePayment, mpHandlePreapproval, mpSignatureOk } from '@/lib/server/mp';

export const dynamic = 'force-dynamic';

// Avisos de Mercado Pago (webhooks). Siempre consultamos el estado real con nuestra credencial.
export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const body = (await req.json().catch(() => ({}))) as { type?: string; topic?: string; action?: string; data?: { id?: string | number } };
  const type = body.type ?? body.topic ?? q.get('type') ?? q.get('topic');
  const id = String(q.get('data.id') ?? body.data?.id ?? q.get('id') ?? '');
  if (!type || !id) return new Response('ok');
  if (!mpSignatureOk(id, req.headers.get('x-signature'), req.headers.get('x-request-id'))) return new Response('firma inválida', { status: 401 });
  try {
    if (type === 'payment') return new Response(await mpHandlePayment(id));
    if (type === 'subscription_preapproval' || type === 'preapproval') return new Response(await mpHandlePreapproval(id));
    if (type === 'subscription_authorized_payment' || type === 'authorized_payment') return new Response(await mpHandleAuthorizedPayment(id));
    return new Response('ok');
  } catch {
    return new Response('reintentar', { status: 500 });
  }
}
