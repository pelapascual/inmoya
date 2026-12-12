import { cookies } from 'next/headers';
import { businessOf, currentUser, type Business } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON, type ListingRow } from '@/lib/server/listings';
import { postData, postImage } from '@/lib/server/posteo';
import { POST_COLORS, isHex, type PostFmt } from '@/lib/posteo';

// Imagen para Instagram de una propiedad del negocio (también de borradores). Solo para su dueño.
// ?f=feed|historia &foto=índice &c=#rrggbb &marca=0|1 &dl=1 (descargar)

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response('Sin sesión', { status: 401 });
  let biz = businessOf(u.id);
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    const b = as ? (db().prepare('SELECT * FROM businesses WHERE id = ?').get(as) as Business | undefined) : undefined;
    if (b) biz = b;
  }
  if (!biz) return new Response('Sin negocio', { status: 403 });
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(Number((await params).id), biz.id) as ListingRow | undefined;
  if (!l) return new Response('No existe', { status: 404 });

  const q = new URL(req.url).searchParams;
  const fmt: PostFmt = q.get('f') === 'historia' ? 'historia' : 'feed';
  const photos = parseJSON<string[]>(l.photos, []);
  const i = Math.max(0, Math.min(photos.length - 1, Number(q.get('foto')) || 0));
  const color = isHex(q.get('c')) ? q.get('c')! : POST_COLORS[0];
  const jpg = await postImage({ fmt, d: postData(l, biz), photo: photos[i], logo: biz.logo, color, zona: l.zona, brand: q.get('marca') !== '0' });
  const name = `${(l.title || l.tipo).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40)}-${fmt}.jpg`;
  return new Response(new Uint8Array(jpg), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=300',
      'Content-Length': String(jpg.length),
      ...(q.get('dl') ? { 'Content-Disposition': `attachment; filename="${name}"` } : {}),
    },
  });
}
