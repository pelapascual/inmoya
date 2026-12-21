import { cookies } from 'next/headers';
import { businessOf, currentUser } from '@/lib/server/auth';
import { isModo, MODO_COOKIE, MODOS, modosFor } from '@/lib/modos';

// Puerta de entrada de la app instalada: abre en el último modo que usaste (Buscar, Publicar o Gestión).
// Sin sesión, o sin negocio, siempre abre en Buscar.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const u = await currentUser();
  const modos = modosFor(u ? businessOf(u.id)?.kind : null);
  const last = (await cookies()).get(MODO_COOKIE)?.value;
  const modo = isModo(last) && modos.includes(last) ? last : 'buscar';
  // Redirección relativa: detrás del hosting, req.url dice "localhost:3000" y la app instalada se iba ahí.
  const url = new URL(MODOS[modo].href, 'http://x');
  const app = new URL(req.url).searchParams.get('app');
  if (app) url.searchParams.set('app', app);
  return new Response(null, { status: 302, headers: { Location: url.pathname + url.search, 'Cache-Control': 'no-store' } });
}
