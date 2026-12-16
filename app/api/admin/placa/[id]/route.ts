import { currentUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { parseJSON, type ListingRow } from '@/lib/server/listings';
import type { Business } from '@/lib/server/auth';
import { postData, postImage } from '@/lib/server/posteo';
import { getHomeContent } from '@/lib/server/home-content';
import { POST_COLORS, type PostFmt } from '@/lib/posteo';

// Placa para el Instagram de InmoYa de cualquier propiedad publicada (solo super admin).
// ?f=feed|historia &dl=1 (descargar)
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u || u.role !== 'admin') return new Response('Solo el equipo de inmoya', { status: 403 });
  const l = db().prepare('SELECT * FROM listings WHERE id = ?').get(Number((await params).id)) as ListingRow | undefined;
  if (!l) return new Response('No existe', { status: 404 });
  const biz = db().prepare('SELECT * FROM businesses WHERE id = ?').get(l.business_id) as unknown as Business;
  const q = new URL(req.url).searchParams;
  const fmt: PostFmt = q.get('f') === 'historia' ? 'historia' : 'feed';
  const ig = getHomeContent().social.instagram || 'inmoya.arg';
  const d = { ...postData(l, biz), bizName: 'inmoya', bizInstagram: ig };
  const photos = parseJSON<string[]>(l.photos, []);
  const jpg = await postImage({ fmt, d, photo: photos[0], logo: 'brand:iso', color: POST_COLORS[0], zona: l.zona, brand: false });
  return new Response(new Uint8Array(jpg), {
    headers: {
      'Content-Type': 'image/jpeg',
      'Cache-Control': 'private, max-age=300',
      ...(q.get('dl') ? { 'Content-Disposition': `attachment; filename="inmoya-${l.id}-${fmt}.jpg"` } : {}),
    },
  });
}
