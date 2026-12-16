import { currentUser } from '@/lib/server/auth';

// El primer nombre de quien tiene la sesión abierta (para el saludo de la portada) y si es super admin (para el botón Editar de cada ficha).
export const dynamic = 'force-dynamic';
export async function GET() {
  const u = await currentUser();
  const nombre = u?.name?.trim().split(/\s+/)[0] ?? null;
  return Response.json({ nombre, admin: u?.role === 'admin' }, { headers: { 'Cache-Control': 'private, no-store' } });
}
