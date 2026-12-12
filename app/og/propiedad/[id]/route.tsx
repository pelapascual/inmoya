import { fmtC, native, propById, propTitle, zoneName } from '@/lib/data';
import { ZONE_ART } from '@/lib/zone-art';
import { publicPropById } from '@/lib/server/listings';
import { ogCard, ogPhoto } from '@/lib/server/og';

// Al compartir una propiedad se ve su foto principal. Si no tiene fotos, una tarjeta con título y precio.

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseInt((await params).id, 10);
  const p = propById(id) ?? publicPropById(id);
  if (!p) return new Response(null, { status: 404 });
  const foto = await ogPhoto(p.photos?.[0]);
  if (foto) return foto;
  const art = ZONE_ART[p.zona];
  return ogCard({
    kicker: `${p.op === 'venta' ? 'En venta' : 'En alquiler'} · ${p.barrio}, ${zoneName(p.zona)}`,
    title: p.title || propTitle(p),
    price: fmtC(p.price, native(p)) + (p.op === 'alquiler' ? '/mes' : ''),
    sub: [p.m2 ? `${p.m2} m²` : '', p.dorms ? `${p.dorms} dorm.` : ''].filter(Boolean).join(' · '),
    photo: p.photos?.[0],
    bg: art?.bg,
    ink: art?.ink,
  });
}
