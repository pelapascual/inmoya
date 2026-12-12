import { currentUser } from '@/lib/server/auth';

// Solo el primer nombre de quien tiene la sesión abierta, para el saludo de la portada. Nada más.
export const dynamic = 'force-dynamic';
export async function GET() {
  const u = await currentUser();
  const nombre = u?.name?.trim().split(/\s+/)[0] ?? null;
  return Response.json({ nombre }, { headers: { 'Cache-Control': 'private, no-store' } });
}
