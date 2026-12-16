import fs from 'node:fs';
import path from 'node:path';
import { cookies } from 'next/headers';
import { currentUser, businessOf } from '@/lib/server/auth';
import { UPLOAD_DIR, db } from '@/lib/server/db';
import { previewWatermark, type WmPos } from '@/lib/server/watermark';

// Vista previa de la marca de agua para "Mi negocio": sobre la última foto que cargaron (o un dibujo de ejemplo).
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return new Response('Sin sesión', { status: 401 });
  let bizId = businessOf(u.id)?.id;
  if (u.role === 'admin') {
    const as = Number((await cookies()).get('iy_as')?.value);
    if (as) bizId = as;
  }
  if (!bizId) return new Response('Sin negocio', { status: 403 });
  const q = new URL(req.url).searchParams;
  const pos = (['br', 'bl', 'c'].includes(q.get('pos') ?? '') ? q.get('pos') : 'br') as WmPos;
  let sample: Buffer | null = null;
  const row = db().prepare(`SELECT photos FROM listings WHERE business_id = ? AND photos != '[]' ORDER BY updated_at DESC LIMIT 1`).get(bizId) as { photos: string } | undefined;
  const first = row ? (JSON.parse(row.photos) as string[])[0] : null;
  const m = first?.match(/^\/media\/(\d+)\/([\w-]+)$/);
  if (m && Number(m[1]) === bizId) sample = await fs.promises.readFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2]}-800.webp`)).catch(() => null);
  const buf = await previewWatermark(bizId, sample, { on: true, v: Date.now() % 100000, pos });
  if (!buf) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(buf), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' } });
}
