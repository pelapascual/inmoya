import { NextRequest } from 'next/server';
import { currentUser, businessOf } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { savePhoto } from '@/lib/server/photos';
import { cookies } from 'next/headers';

export async function POST(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (origin && host && new URL(origin).host !== host) return new Response('Origen no permitido', { status: 403 });
  const u = await currentUser();
  if (!u) return new Response('Sin sesión', { status: 401 });
  let bizId = businessOf(u.id)?.id;
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    if (as && db().prepare('SELECT 1 FROM businesses WHERE id = ?').get(as)) bizId = as;
  }
  const fd = await req.formData().catch(() => null);
  // El super admin editando una propiedad desde su panel: la foto va a la carpeta del negocio dueño de esa propiedad.
  const lid = Number(fd?.get('listing'));
  if (u.role === 'admin' && lid) {
    const l = db().prepare('SELECT business_id FROM listings WHERE id = ?').get(lid) as { business_id: number } | undefined;
    if (l) bizId = l.business_id;
  }
  if (!bizId) return new Response('Sin negocio', { status: 403 });
  const file = fd?.get('file');
  if (!(file instanceof File)) return new Response('Falta la foto', { status: 400 });
  if (file.size > 20e6) return new Response('La foto pesa más de 20 MB', { status: 413 });
  try {
    const url = await savePhoto(bizId, Buffer.from(await file.arrayBuffer()));
    return Response.json({ url });
  } catch {
    return new Response('No pudimos leer esa imagen', { status: 415 });
  }
}
