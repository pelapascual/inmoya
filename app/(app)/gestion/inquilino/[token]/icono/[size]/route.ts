import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { UPLOAD_DIR } from '@/lib/server/db';
import { loadPortal } from '@/lib/server/portal';

// Ícono de la app del inquilino: el logo de la inmobiliaria sobre blanco, con la llavecita de inmoya Gestión en la esquina.
// Sin logo, va el ícono de inmoya Gestión.
export async function GET(_: Request, { params }: { params: Promise<{ token: string; size: string }> }) {
  const { token, size } = await params;
  const P = loadPortal(token);
  if (!P) return new Response('No encontrado', { status: 404 });
  const mask = size.endsWith('m');
  const n = [180, 192, 512].includes(parseInt(size)) ? parseInt(size) : 192;
  const pub = (f: string) => fs.promises.readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', f));
  const m = P.biz.logo?.match(/^\/media\/(\d+)\/([\w-]+)$/);
  let png: Buffer;
  try {
    if (!m) throw new Error('sin logo');
    const inner = Math.round(n * (mask ? 0.56 : 0.72));
    const logo = await sharp(await fs.promises.readFile(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2]}-800.webp`))).resize({ width: inner, height: inner, fit: 'inside' }).png().toBuffer();
    const bs = Math.round(n * 0.26);
    const badge = await sharp(await pub('icons/ges-192.png')).resize(bs, bs).png().toBuffer();
    const pad = Math.round(n * (mask ? 0.14 : 0.04));
    png = await sharp({ create: { width: n, height: n, channels: 4, background: '#ffffff' } })
      .composite([{ input: logo, gravity: 'center' }, { input: badge, left: n - bs - pad, top: n - bs - pad }])
      .png().toBuffer();
  } catch {
    png = await sharp(await pub(mask ? 'icons/ges-mask-512.png' : 'icons/ges-512.png')).resize(n, n).png().toBuffer();
  }
  return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/png', 'cache-control': 'private, max-age=86400' } });
}
