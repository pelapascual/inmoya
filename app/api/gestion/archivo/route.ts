import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { businessOf, currentUser } from '@/lib/server/auth';
import { readGFile } from '@/lib/server/gestion';

// Contratos y comprobantes de inmoya Gestión: solo los ve el negocio dueño (o el super admin entrando como ese negocio).
export async function GET(req: NextRequest) {
  const u = await currentUser();
  if (!u) return new Response('No encontrado', { status: 404 });
  let bizId = businessOf(u.id)?.id ?? 0;
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    if (as) bizId = as;
  }
  const f = readGFile(req.nextUrl.searchParams.get('f') ?? '', bizId);
  if (!f) return new Response('No encontrado', { status: 404 });
  return new Response(new Uint8Array(f.buf), { headers: { 'content-type': f.type, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' } });
}
