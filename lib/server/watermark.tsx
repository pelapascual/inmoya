import 'server-only';
// Marca de agua en las fotos: logo de inmoya abajo a la derecha + logo del negocio abajo a la izquierda (si no cargó logo, solo el de inmoya, más chico),
// cada uno en una pastilla semitransparente. Las fotos originales nunca se tocan: la versión con marca se genera
// la primera vez que alguien la pide y queda guardada. Al cambiar algo sube la versión (v) y las fotos públicas cambian de dirección.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ImageResponse } from 'next/og';
import { UPLOAD_DIR, db, getSetting } from './db';
import { ISO_URL, NAVY, loadFonts } from './og';

export type WmPos = 'br' | 'bl' | 'c';
/** Lo guardado en el negocio (settings.marca). Solo el super admin lo cambia; el negocio no lo toca. */
export interface WmSaved { logo: boolean; pos: WmPos; inmoyaPos: WmPos; v: number }
/** Lo que se aplica de verdad a las fotos: on = lleva algún sello; v = versión que va en la dirección de la foto. */
export interface WmConfig extends WmSaved { on: boolean; inmoya: boolean }
export const WM_DEFAULT: WmSaved = { logo: true, pos: 'bl', inmoyaPos: 'br', v: 1 };
const POS: WmPos[] = ['br', 'bl', 'c'];
export const asPos = (p: unknown, d: WmPos): WmPos => (POS.includes(p as WmPos) ? (p as WmPos) : d);

type BizRow = { id: number; name: string; logo: string | null; settings: string };
const bizRow = (id: number) => db().prepare('SELECT id, name, logo, settings FROM businesses WHERE id = ?').get(id) as BizRow | undefined;
/** La marca guardada del negocio. La vieja (settings.wm, que prendía y movía el negocio) ya no se usa. */
export const wmOf = (settings: string | null | undefined): WmSaved => {
  try {
    const m = (JSON.parse(settings || '{}') as { marca?: Partial<WmSaved> }).marca ?? {};
    return {
      logo: m.logo !== false,
      pos: asPos(m.pos, WM_DEFAULT.pos),
      inmoyaPos: asPos(m.inmoyaPos, WM_DEFAULT.inmoyaPos),
      v: Number(m.v) > 0 ? Math.floor(Number(m.v)) : 1,
    };
  } catch {
    return WM_DEFAULT;
  }
};

// Pedido de Pela (17/12): en TODAS las fotos va el logo de inmoya abajo a la derecha y el del negocio abajo a la izquierda.
// El negocio no puede apagarlos ni moverlos. El super admin sí: el sello de inmoya en general (Todo lo publicado)
// y, entrando como el negocio, su logo y los lugares de cada uno.
export const wmGlobal = () => ({ on: true, v: 1, ...getSetting<{ on?: boolean; v?: number }>('wm_global', {}) });
// Las versiones arrancan en 10 millones para no chocar con las fotos con marca que ya están guardadas del esquema anterior.
const BASE = 10_000_000;
/** Lo que se aplica de verdad a las fotos de un negocio. */
export function wmEffective(settings: string | null | undefined): WmConfig {
  const own = wmOf(settings);
  const g = wmGlobal();
  const inmoya = g.on;
  return { ...own, inmoya, on: inmoya || own.logo, v: BASE + own.v * 10_000 + (g.v % 10_000) };
}

/** Dirección pública de una foto: con marca de agua si lleva algún sello. */
export function publicPhoto(url: string, wm: { on: boolean; v: number }) {
  return wm.on && /^\/media\/\d+\/[\w-]{12}$/.test(url) ? `${url}_w${wm.v}` : url;
}

const cache = new Map<string, Buffer>();
type Kind = 'inmoya' | 'biz';

/** Pastilla con el logo de inmoya, el del negocio o los dos (si van en el mismo lugar), del ancho pedido, en PNG con transparencia. */
async function overlay(b: BizRow, kinds: Kind[], height: number, maxWidth: number): Promise<Buffer> {
  const key = `${b.id}|${b.logo}|${b.name}|${kinds.join('+')}|${height}|${maxWidth}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const withInmoya = kinds.includes('inmoya');
  const withBiz = kinds.includes('biz');
  let logo: string | null = null;
  if (withBiz && b.logo) {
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
  const img = new ImageResponse(
    (
      <div style={{ width: 1000, height: H, display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, background: 'rgba(23,21,59,0.55)', borderRadius: 999, padding: withInmoya ? '22px 40px 22px 28px' : '22px 30px' }}>
          {withInmoya ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <img src={ISO_URL} width={84} height={84} alt="" />
              <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, letterSpacing: -2, fontFamily: 'Space Grotesk' }}>
                <span style={{ color: '#fff' }}>inmo</span>
                <span style={{ color: '#5ee0b5' }}>ya</span>
              </div>
            </div>
          ) : null}
          {withInmoya && withBiz ? <div style={{ width: 3, height: 84, background: 'rgba(255,255,255,0.55)', display: 'flex' }} /> : null}
          {!withBiz ? null : logo ? (
            <div style={{ display: 'flex', background: '#fff', borderRadius: 18, padding: '8px 14px', alignItems: 'center' }}>
              <img src={logo} height={92} style={{ maxWidth: 420, objectFit: 'contain' }} alt="" />
            </div>
          ) : (
            <span style={{ color: '#fff', fontSize: 52, fontWeight: 700, fontFamily: 'Space Grotesk', maxWidth: withInmoya ? 480 : 700, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>{b.name}</span>
          )}
        </div>
      </div>
    ),
    { width: 1000, height: H, fonts: fonts.length ? fonts : undefined },
  );
  // Todas las pastillas salen del mismo alto (el pedido), sin pasar del ancho máximo.
  const png = await sharp(Buffer.from(await img.arrayBuffer())).trim({ threshold: 0 }).resize({ height: Math.max(24, height), width: Math.max(80, maxWidth), fit: 'inside' }).png().toBuffer();
  if (cache.size > 200) cache.clear();
  cache.set(key, png);
  return png;
}

/** Aplica la marca a una imagen (buffer) y devuelve WebP: cada sello en su lugar, o los dos juntos si comparten lugar. */
export async function applyWatermark(b: BizRow, input: Buffer, wm: Pick<WmConfig, 'inmoya' | 'inmoyaPos' | 'logo' | 'pos'>, quality = 78) {
  const img = sharp(input);
  const { width = 1600, height = 1000 } = await img.metadata();
  const groups = new Map<WmPos, Kind[]>();
  if (wm.inmoya) groups.set(wm.inmoyaPos, ['inmoya']);
  // Sin logo cargado no va el nombre del negocio: sale solo el de inmoya, más chico (pedido de Pela, 17/12).
  const bizLogo = wm.logo && !!b.logo;
  if (bizLogo) groups.set(wm.pos, [...(groups.get(wm.pos) ?? []), 'biz']);
  const k = bizLogo ? 1 : 0.65;
  const wide = width >= height;
  const pad = Math.round(width * 0.025);
  const layers: { input: Buffer; left: number; top: number }[] = [];
  for (const [pos, kinds] of groups) {
    // Las pastillas miden ~6,5 % del ancho de alto en fotos horizontales y ~9 % en verticales; de ancho, hasta 45 % (juntas, 62 / 90 %).
    const ow = Math.round(width * (kinds.length > 1 ? (wide ? 0.62 : 0.9) : wide ? 0.45 : 0.46));
    let ov = await overlay(b, kinds, Math.round(width * (wide ? 0.065 : 0.09) * k), ow);
    const om = await sharp(ov).metadata();
    const w = om.width ?? ow;
    const h = om.height ?? 60;
    const left = pos === 'bl' ? pad : pos === 'c' ? Math.round((width - w) / 2) : width - w - pad;
    const top = pos === 'c' ? Math.round((height - h) / 2) : height - h - pad;
    if (pos === 'c') ov = await sharp(ov).ensureAlpha().linear([1, 1, 1, 0.8], [0, 0, 0, 0]).png().toBuffer();
    layers.push({ input: ov, left: Math.max(0, left), top: Math.max(0, top) });
  }
  return (layers.length ? img.composite(layers) : img).webp({ quality }).toBuffer();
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
    const buf = await applyWatermark(b, await fs.promises.readFile(orig), wm, size === '800' ? 74 : 78);
    await fs.promises.writeFile(out, buf);
    return buf;
  } catch (e) {
    console.error('[marca de agua]', e);
    return fs.promises.readFile(orig).catch(() => null);
  }
}

/** Vista previa para el panel (tal como salen sus fotos hoy), sobre una foto del negocio o un fondo de ejemplo. */
export async function previewWatermark(bizId: number, sample: Buffer | null) {
  const b = bizRow(bizId);
  if (!b) return null;
  const wm = wmEffective(b.settings);
  const base = sample ?? await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#8fb3a6' } })
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9ec9e6"/><stop offset=".62" stop-color="#e8eef2"/><stop offset=".62" stop-color="#7d9b5a"/><stop offset="1" stop-color="#5f7d43"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><polygon points="380,500 600,330 820,500" fill="${NAVY}"/><rect x="420" y="500" width="360" height="200" fill="#f3e3c8"/><rect x="570" y="590" width="60" height="110" fill="#8a5a3b"/></svg>`) }]).png().toBuffer();
  return applyWatermark(b, base, wm);
}
