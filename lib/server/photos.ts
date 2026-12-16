import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { UPLOAD_DIR } from './db';
import { safeFetch } from './fetch';

// Cada foto se guarda ya optimizada en dos tamaños WebP (800 y 1600 px de ancho), sin datos EXIF (ubicación, cámara).
// Una foto de celular de 5 MB queda en unos 150 a 300 KB. Se sirven desde /media con caché de un año.
export async function savePhoto(bizId: number, input: Buffer): Promise<string> {
  const id = crypto.randomBytes(9).toString('base64url');
  const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, String(bizId));
  await fs.promises.mkdir(dir, { recursive: true });
  const img = sharp(input, { failOn: 'error', limitInputPixels: 60e6 }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error('No es una imagen');
  await Promise.all([
    img.clone().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(dir, `${id}-1600.webp`)),
    img.clone().resize({ width: 800, height: 800, fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toFile(path.join(dir, `${id}-800.webp`)),
  ]);
  return `/media/${bizId}/${id}`;
}

export async function savePhotoFromUrl(bizId: number, url: string) {
  const r = await safeFetch(url, { maxBytes: 15e6, accept: 'image/*' });
  if (!r) return null;
  try {
    return await savePhoto(bizId, r.body);
  } catch {
    return null;
  }
}

export async function deletePhotos(urls: string[]) {
  for (const u of urls) {
    const m = u.match(/^\/media\/(\d+)\/([\w-]+)$/);
    if (!m) continue;
    const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1]);
    // Las dos medidas y, si las hubo, las copias con marca de agua.
    const files = await fs.promises.readdir(dir).catch(() => [] as string[]);
    for (const f of files) if (f.startsWith(m[2] + '-')) await fs.promises.rm(path.join(dir, f), { force: true });
  }
}
