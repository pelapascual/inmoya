import { NextRequest } from 'next/server';
import { removeSub, saveSub } from '@/lib/server/push';
import { businessOf, currentUser } from '@/lib/server/auth';

// Guarda (o borra) la suscripción push de este celu/compu. tokens = alertas y favoritos de este navegador.
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const sub = b?.sub as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined;
  const endpoint = str(sub?.endpoint, 1000);
  if (!/^https:\/\//.test(endpoint)) return new Response('Suscripción inválida', { status: 400 });
  if (b?.off) { removeSub(endpoint); return new Response(null, { status: 204 }); }
  const p256dh = str(sub?.keys?.p256dh, 200), auth = str(sub?.keys?.auth, 100);
  if (!p256dh || !auth) return new Response('Suscripción inválida', { status: 400 });
  const u = await currentUser();
  const biz = u ? businessOf(u.id) : undefined;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').map((x) => (x as string).slice(0, 60)) : []);
  saveSub({
    endpoint, p256dh, auth, kind: b?.kind === 'negocio' || biz ? 'negocio' : 'cliente', userId: u?.id ?? null, businessId: biz?.id ?? null,
    tokens: list(b?.tokens), zonas: list(b?.zonas), device: b?.device === 'celu' ? 'celu' : 'compu',
  });
  return new Response(null, { status: 204 });
}
