import fs from 'node:fs';
import path from 'node:path';
import { UPLOAD_DIR } from '@/lib/server/db';

// Sirve las fotos subidas por los negocios (ya optimizadas en WebP al subirlas). Se cachean un año.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const parts = (await params).path;
  if (parts.some((p) => !/^[a-zA-Z0-9_.-]+$/.test(p) || p.startsWith('.'))) return new Response(null, { status: 400 });
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, ...parts);
  if (!file.startsWith(UPLOAD_DIR + path.sep) || !file.endsWith('.webp')) return new Response(null, { status: 404 });
  try {
    const buf = await fs.promises.readFile(file);
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable', 'Content-Length': String(buf.length) },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
