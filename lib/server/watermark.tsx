import 'server-only';
// Marca de agua en las fotos: logo de inmoya + logo (o nombre) del negocio, en una pastilla semitransparente.
// Las fotos originales nunca se tocan: la versión con marca se genera la primera vez que alguien la pide y queda guardada.
// Cada negocio la prende o apaga desde "Mi negocio"; al cambiarla sube la versión (v) y las fotos públicas cambian de dirección.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ImageResponse } from 'next/og';
import { UPLOAD_DIR, db, getSetting } from './db';
import { ISO_URL, NAVY, loadFonts } from './og';

export type WmPos = 'br' | 'bl' | 'c';
export interface WmConfig { on: boolean; v: number; pos: WmPos }
export const WM_DEFAULT: WmConfig = { on: false, v: 1, pos: 'br' };

type BizRow = { id: number; name: string; logo: string | null; settings: string };
const bizRow = (id: number) => db().prepare('SELECT id, name, logo, settings FROM businesses WHERE id = ?').get(id) as BizRow | undefined;
export const wmOf = (settings: string | null | undefined): WmConfig => {
  try {
    return { ...WM_DEFAULT, ...(JSON.parse(settings || '{}') as { wm?: Partial<WmConfig> }).wm };
  } catch {
    return WM_DEFAULT;
  }
};

// Sello de inmoya en TODAS las fotos (pedido de Pela, 14/12): si el negocio no prendió su marca de agua,
// igual va el logo de inmoya chiquito abajo a la derecha. Se apaga en Super admin → Todo lo publicado. v >= GLOBAL = solo inmoya.
const GLOBAL = 100000;
export const wmGlobal = () => ({ on: true, v: 1, ...getSetting<{ on?: boolean; v?: number }>('wm_global', {}) });
/** Lo que se aplica de verdad a las fotos de un negocio: su marca, o el sello de inmoya. */
export function wmEffective(settings: string | null | undefined): WmConfig {
  const own = wmOf(settings);
  if (own.on) return own;
  const g = wmGlobal();
  return g.on ? { on: true, v: GLOBAL + g.v, pos: 'br' } : own;
}

/** Dirección pública de una foto: con marca de agua si el negocio la tiene prendida. */
export function publicPhoto(url: string, wm: WmConfig) {
  return wm.on && /^\/media\/\d+\/[\w-]{12}$/.test(url) ? `${url}_w${wm.v}` : url;
}

const cache = new Map<string, Buffer>();

/** Pastilla con los dos logos, del ancho pedido, en PNG con transparencia. */
async function overlay(b: BizRow, width: number, v: number): Promise<Buffer> {
  const key = `${b.id}-${v}-${width}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const s = width / 1000; // todo está pensado para una pastilla de 1000 px y se escala
  let logo: string | null = null;
  if (b.logo) {
    try {
      // El logo es una foto subida como las demás (/media/ID/xxxx): usamos su versión de 800 px.
      const m = b.logo.match(/^\/media\/(\d+)\/([\w-]+)$/);
      if (!m) throw new Error('logo');
      const f = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, m[1], `${m[2]}-800.webp`);
      const png = await sharp(await fs.promises.readFile(f)).resize({ height: 200, width: 520, fit: 'inside' }).png().toBuffer();
      logo = 'data:image/png;base64,' + png.toString('base64');
    } catch {}
  }
  const fonts = await loadFonts();
  const H = 170;
  const only = v >= GLOBAL;
  const img = new ImageResponse(
    (
      <div style={{ width: 1000, height: H, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, background: 'rgba(23,21,59,0.55)', borderRadius: 999, padding: '22px 40px 22px 28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <img src={ISO_URL} width={84} height={84} alt="" />
            <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, letterSpacing: -2, fontFamily: 'Space Grotesk' }}>
              <span style={{ color: '#fff' }}>inmo</span>
              <span style={{ color: '#5ee0b5' }}>ya</span>
            </div>
          </div>
          {only ? null : <div style={{ width: 3, height: 84, background: 'rgba(255,255,255,0.55)', display: 'flex' }} />}
          {only ? null : logo ? (
            <div style={{ display: 'flex', background: '#fff', borderRadius: 18, padding: '8px 14px', alignItems: 'center' }}>
              <img src={logo} height={92} style={{ maxWidth: 420, objectFit: 'contain' }} alt="" />
            </div>
          ) : (
            <span style={{ color: '#fff', fontSize: 52, fontWeight: 700, fontFamily: 'Space Grotesk', maxWidth: 480, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{b.name}</span>
          )}
        </div>
      </div>
    ),
    { width: 1000, height: H, fonts: fonts.length ? fonts : undefined },
  );
  const png = await sharp(Buffer.from(await img.arrayBuffer())).trim({ threshold: 0 }).resize({ width: Math.max(120, Math.round(1000 * s)), fit: 'inside' }).png().toBuffer();
  if (cache.size > 200) cache.clear();
  cache.set(key, png);
  return png;
}

/** Aplica la marca a una imagen (buffer) y devuelve WebP. */
export async function applyWatermark(b: BizRow, input: Buffer, pos: WmPos, v: number, quality = 78) {
  const img = sharp(input);
  const { width = 1600, height = 1000 } = await img.metadata();
  // La pastilla ocupa ~40 % del ancho en fotos horizontales y ~60 % en verticales.
  const ow = Math.round(width * (v >= GLOBAL ? (width >= height ? 0.2 : 0.3) : width >= height ? 0.4 : 0.62));
  let ov = await overlay(b, ow, v);
  const om = await sharp(ov).metadata();
  const pad = Math.round(width * 0.025);
  const left = pos === 'bl' ? pad : pos === 'c' ? Math.round((width - (om.width ?? ow)) / 2) : width - (om.width ?? ow) - pad;
  const top = pos === 'c' ? Math.round((height - (om.height ?? 60)) / 2) : height - (om.height ?? 60) - pad;
  if (pos === 'c') ov = await sharp(ov).ensureAlpha().linear([1, 1, 1, 0.8], [0, 0, 0, 0]).png().toBuffer();
  return img.composite([{ input: ov, left: Math.max(0, left), top: Math.max(0, top) }]).webp({ quality }).toBuffer();
}

/** Para la ruta /media: genera (o lee) la versión con marca de una foto. */
export async function watermarkedFile(bizId: number, id: string, size: string, v: number): Promise<Buffer | null> {
  const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, String(bizId));
  const orig = path.join(dir, `${id}-${size}.webp`);
  const b = bizRow(bizId);
  if (!b) return null;
  const wm = wmEffective(b.settings);
  if (!wm.on || wm.v !== v) return fs.promises.readFile(orig).catch(() => null); // apagada o vieja: va la original
  const out = path.join(dir, `${id}-${size}-wm${v}.webp`);
  try {
    return await fs.promises.readFile(out);
  } catch {}
  try {
    const buf = await applyWatermark(b, await fs.promises.readFile(orig), wm.pos, v, size === '800' ? 74 : 78);
    await fs.promises.writeFile(out, buf);
    return buf;
  } catch (e) {
    console.error('[marca de agua]', e);
    return fs.promises.readFile(orig).catch(() => null);
  }
}

/** Vista previa para el panel, sobre una foto del negocio o un fondo de ejemplo. */
export async function previewWatermark(bizId: number, sample: Buffer | null, wm: WmConfig) {
  const b = bizRow(bizId);
  if (!b) return null;
  const base = sample ?? await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#8fb3a6' } })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec9e6"/><stop offset=".62" stop-color="#e8eef2"/><stop offset=".62" stop-color="#7d9b5a"/><stop offset="1" stop-color="#5f7d43"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><polygon points="380,500 600,330 820,500" fill="${NAVY}"/><rect x="420" y="500" width="360" height="200" fill="#f3e3c8"/><rect x="570" y="590" width="60" height="110" fill="#8a5a3b"/></svg>`) }]).png().toBuffer();
  return applyWatermark(b, base, wm.pos, wm.v * 1000 + (wm.pos === 'c' ? 1 : wm.pos === 'bl' ? 2 : 3));
}
