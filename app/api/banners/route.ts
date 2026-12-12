import { NextRequest } from 'next/server';
import { pickBanners } from '@/lib/server/banners';
import { getSetting } from '@/lib/server/db';
import { slotById, type SlotId } from '@/lib/ad-slots';

// Devuelve los banners que corresponden a un espacio según lo que está mirando la persona.
export const dynamic = 'force-dynamic';

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const slot = q.get('slot') || '';
  if (!slotById(slot)) return Response.json({ banners: [] }, { status: 400 });
  const list = (k: string) => (q.get(k) || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const dev = q.get('dev');
  const banners = pickBanners(
    {
      slot: slot as SlotId,
      zonas: list('z'),
      op: q.get('op') || undefined,
      tipo: q.get('tipo') || undefined,
      prop: Number(q.get('prop')) || undefined,
      device: dev === 'celu' || dev === 'compu' ? dev : undefined,
    },
    Math.min(8, Math.max(1, Number(q.get('n')) || 1)),
  );
  // libre: si el espacio queda vacío se muestra "Espacio disponible" (se apaga desde el super admin).
  return Response.json({ banners, libre: getSetting<boolean>('ads_libre', true) }, { headers: { 'Cache-Control': 'no-store' } });
}
