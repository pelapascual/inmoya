import { NextRequest } from 'next/server';
import { handleRentPayment } from '@/lib/server/gestion-mp';

export const dynamic = 'force-dynamic';

// Avisos de Mercado Pago por alquileres cobrados con la cuenta de cada inmobiliaria (?b=negocio).
// No confiamos en lo que llega: consultamos el pago con la credencial de esa inmobiliaria.
export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const biz = Number(q.get('b'));
  const body = (await req.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };
  const type = body.type ?? body.topic ?? q.get('type') ?? q.get('topic');
  const id = String(q.get('data.id') ?? body.data?.id ?? q.get('id') ?? '');
  if (!biz || type !== 'payment' || !id) return new Response('ok');
  try {
    return new Response(await handleRentPayment(biz, id));
  } catch {
    return new Response('reintentar', { status: 500 });
  }
}
