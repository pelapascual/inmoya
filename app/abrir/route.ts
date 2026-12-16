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
  const url = new URL(MODOS[modo].href, req.url);
  const app = new URL(req.url).searchParams.get('app');
  if (app) url.searchParams.set('app', app);
  return Response.redirect(url, 302);
}
