import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { currentUser } from '@/lib/server/auth';
import { actualizador } from '@/lib/server/updater';

// El super admin sube un zip del sitio (el mismo formato que inmoya-cpanel.zip) y se instala solo.
// Se guarda en disco por partes (no en memoria), se revisa y se instala dejando la versión anterior para volver atrás.
const MAX = 200 * 1024 * 1024;

export async function POST(req: Request) {
  const u = await currentUser();
  if (!u || u.role !== 'admin') return Response.json({ error: 'Solo el super admin puede subir versiones.' }, { status: 403 });
  const a = actualizador();
  if (!a?.instalarZip || !a.carpetaSubida) return Response.json({ error: 'Primero actualizá una vez con el botón de GitHub: esta función viene en esa versión.' }, { status: 409 });
  if (a.info().ocupado) return Response.json({ error: 'Ya hay una actualización en curso.' }, { status: 409 });
  const len = Number(req.headers.get('content-length') || 0);
  if (len > MAX) return Response.json({ error: 'El zip es demasiado grande (máximo 200 MB).' }, { status: 413 });
  const nombre = decodeURIComponent(req.headers.get('x-archivo') || 'sitio.zip').replace(/[^\w.\- ]/g, '').slice(0, 80);
  if (!/\.zip$/i.test(nombre)) return Response.json({ error: 'Tiene que ser un archivo .zip.' }, { status: 400 });
  if (!req.body) return Response.json({ error: 'No llegó ningún archivo.' }, { status: 400 });

  fs.mkdirSync(a.carpetaSubida, { recursive: true });
  const file = path.join(a.carpetaSubida, `subida-${Date.now()}.zip`);
  let total = 0;
  try {
    const src = Readable.fromWeb(req.body as import('node:stream/web').ReadableStream<Uint8Array>);
    src.on('data', (c: Buffer) => {
      total += c.length;
      if (total > MAX) src.destroy(new Error('El zip es demasiado grande (máximo 200 MB).'));
    });
    await pipeline(src, fs.createWriteStream(file));
  } catch (e) {
    fs.rmSync(file, { force: true });
    return Response.json({ error: e instanceof Error ? e.message : 'No se pudo recibir el archivo.' }, { status: 400 });
  }
  // Se lanza la instalación: si el zip no sirve, queda el error en la pantalla y el sitio sigue como estaba.
  a.instalarZip(file, nombre).catch(() => {});
  return Response.json({ ok: true });
}
