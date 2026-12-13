import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ImageResponse } from 'next/og';
import { UPLOAD_DIR } from './db';

// Imágenes para cuando se comparte un link (WhatsApp, Facebook, X…): foto, título y precio.
// Se generan al vuelo, se pasan a JPG liviano (WhatsApp no muestra imágenes pesadas) y se cachean un día.

const W = 1200, H = 630;

let fonts: { name: string; data: Buffer; weight: 500 | 700; style: 'normal' }[] | null = null;
export async function loadFonts() {
  if (fonts) return fonts;
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', 'fonts');
  try {
    fonts = [
      { name: 'Space Grotesk', data: await fs.promises.readFile(path.join(dir, 'SpaceGrotesk-Bold.ttf')), weight: 700, style: 'normal' },
      { name: 'Inter', data: await fs.promises.readFile(path.join(dir, 'Inter-Medium.ttf')), weight: 500, style: 'normal' },
    ];
  } catch {
    fonts = [];
  }
  return fonts;
}
export const NAVY = '#17153b', MINT = '#5ee0b5';
const ISO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M8 27 32 8l24 19v18a7 7 0 0 1-7 7H27l-11 9v-9h-1a7 7 0 0 1-7-7z" fill="${MINT}"/><path d="M21 33l7.5 7.5L44 25" fill="none" stroke="${NAVY}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
export const ISO_URL = 'data:image/svg+xml;base64,' + Buffer.from(ISO).toString('base64');

/** Foto subida (/media/…-1600.webp) pasada a JPG para poder dibujarla. */
async function photoData(url?: string) {
  const m = url?.match(/^\/media\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)$/);
  if (!m) return null;
  // La versión con marca de agua termina en _wN: para la imagen de compartir usamos la original.
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2].replace(/_w\d+$/, '')}-1600.webp`);
  try {
    const buf = await sharp(await fs.promises.readFile(file)).resize(W, H, { fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();
    return 'data:image/jpeg;base64,' + buf.toString('base64');
  } catch {
    return null;
  }
}

/**
 * La foto principal tal cual (sin textos encima), pasada a JPG liviano de hasta 1200 px:
 * es lo que se ve al compartir una propiedad. Devuelve null si no hay foto subida.
 */
export async function ogPhoto(url?: string) {
  const m = url?.match(/^\/media\/([a-zA-Z0-9_-]+)\/([a-zA-Z0-9_-]+)$/);
  if (!m) return null;
  const file = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2]}-1600.webp`);
  try {
    const jpg = await sharp(await fs.promises.readFile(file))
      .resize({ width: W, height: W, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpg), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800', 'Content-Length': String(jpg.length) },
    });
  } catch {
    return null;
  }
}

export async function ogCard(o: { kicker: string; title: string; price?: string; sub?: string; photo?: string; bg?: string; ink?: string }) {
  const photo = await photoData(o.photo);
  const f = await loadFonts();
  const dark = !!photo || !o.bg;
  const fg = dark ? '#fff' : o.ink || NAVY;
  const img = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', position: 'relative', background: o.bg || NAVY, fontFamily: 'Inter' }}>
        {photo && <img src={photo} width={W} height={H} style={{ position: 'absolute', inset: 0, objectFit: 'cover' }} alt="" />}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: photo ? 360 : H, display: 'flex', background: photo ? 'linear-gradient(180deg, rgba(23,21,59,0) 0%, rgba(23,21,59,.92) 70%)' : 'transparent' }} />
        <div style={{ position: 'absolute', left: 56, top: 48, display: 'flex', alignItems: 'center', gap: 14, background: NAVY, borderRadius: 99, padding: '10px 22px 10px 14px' }}>
          <img src={ISO_URL} width={44} height={44} alt="" />
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 700, letterSpacing: -1, fontFamily: 'Space Grotesk' }}>
            <span style={{ color: '#fff' }}>inmo</span>
            <span style={{ color: MINT }}>ya</span>
          </div>
        </div>
        <div style={{ position: 'absolute', left: 56, right: 56, bottom: 52, display: 'flex', flexDirection: 'column', gap: 10, color: fg }}>
          <span style={{ fontSize: 28, opacity: 0.9 }}>{o.kicker}</span>
          <span style={{ fontSize: o.title.length > 60 ? 48 : 58, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1.5, fontFamily: 'Space Grotesk' }}>{o.title}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 6 }}>
            {o.price && <span style={{ background: MINT, color: NAVY, fontSize: 40, fontWeight: 700, fontFamily: 'Space Grotesk', borderRadius: 18, padding: '6px 20px' }}>{o.price}</span>}
            {o.sub && <span style={{ fontSize: 28, opacity: 0.9 }}>{o.sub}</span>}
          </div>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: f.length ? f : undefined },
  );
  const jpg = await sharp(Buffer.from(await img.arrayBuffer())).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800', 'Content-Length': String(jpg.length) },
  });
}

/** Imagen para compartir el sitio: el logo grande, centrado, con el slogan. */
export async function ogLogo() {
  const f = await loadFonts();
  const img = new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: NAVY, fontFamily: 'Inter', position: 'relative' }}>
        <div style={{ position: 'absolute', left: -120, top: -160, width: 520, height: 520, borderRadius: 999, background: 'rgba(94,224,181,0.10)', display: 'flex' }} />
        <div style={{ position: 'absolute', right: -140, bottom: -200, width: 600, height: 600, borderRadius: 999, background: 'rgba(94,224,181,0.08)', display: 'flex' }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 34 }}>
          <img src={ISO_URL} width={200} height={200} alt="" />
          <div style={{ display: 'flex', fontSize: 190, fontWeight: 700, letterSpacing: -8, fontFamily: 'Space Grotesk', lineHeight: 1 }}>
            <span style={{ color: '#fff' }}>inmo</span>
            <span style={{ color: MINT }}>ya</span>
          </div>
        </div>
        <span style={{ marginTop: 34, fontSize: 52, color: MINT, fontWeight: 700, fontFamily: 'Space Grotesk', letterSpacing: -1 }}>Tu lugar, ya.</span>
        <span style={{ marginTop: 14, fontSize: 30, color: 'rgba(255,255,255,0.8)' }}>Todas las propiedades de Mendoza en un solo lugar</span>
      </div>
    ),
    { width: W, height: H, fonts: f.length ? f : undefined },
  );
  const jpg = await sharp(Buffer.from(await img.arrayBuffer())).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800', 'Content-Length': String(jpg.length) },
  });
}
