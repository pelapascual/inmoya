import fs from 'node:fs';
import path from 'node:path';
import { UPLOAD_DIR } from '@/lib/server/db';
import { watermarkedFile } from '@/lib/server/watermark';

// Sirve las fotos subidas por los negocios (ya optimizadas en WebP al subirlas). Se cachean un año.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (parts.some((p) => !/^[a-zA-Z0-9_.-]+$/.test(p) || p.startsWith('.'))) return new Response(null, { status: 400 });
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, ...parts);
  if (!file.startsWith(UPLOAD_DIR + path.sep) || !file.endsWith('.webp')) return new Response(null, { status: 404 });
  // Foto con marca de agua: /media/NEGOCIO/FOTO_wV-800.webp (se arma la primera vez y queda guardada).
  const wm = parts.length === 2 ? parts[1].match(/^([\w-]{12})_w(\d+)-(800|1600)\.webp$/) : null;
  if (wm && /^\d+$/.test(parts[0])) {
    const buf = await watermarkedFile(Number(parts[0]), wm[1], wm[3], Number(wm[2]));
    if (!buf) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(buf.length) },
    });
  }
  try {
    const buf = await fs.promises.readFile(file);
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(buf.length) },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
