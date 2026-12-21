import { businessOf, currentUser } from '@/lib/server/auth';
import { modosFor } from '@/lib/modos';

// El primer nombre de quien tiene la sesión abierta (para el saludo de la portada), si es super admin (para el botón Editar de cada ficha)
// y los modos de la app que puede usar (Buscar, Publicar, Gestión), para el selector de arriba.
export const dynamic = 'force-dynamic';
export async function GET() {
  const u = await currentUser();
  const nombre = u?.name?.trim().split(/\s+/)[0] ?? null;
  const modos = modosFor(u ? businessOf(u.id)?.kind : null);
  return Response.json({ nombre, quien: u ? (u.name?.trim() || u.email) : null, admin: u?.role === 'admin', sesion: Boolean(u), modos }, { headers: { 'Cache-Control': 'private, no-store' } });
}
