import 'server-only';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { UPLOAD_DIR, db, getSetting, now } from './db';
import { SLOTS, type PublicBanner, type SlotId, type Target } from '@/lib/ad-slots';

// Banners y publicidad: quién anuncia, en qué espacios, a quién se le muestra y cómo rinde.
// Los banners se piden desde el navegador (/api/banners), así las páginas siguen siendo estáticas y rápidas.

export type Banner = {
  id: number; name: string; business_id: number | null; advertiser: string; kind: 'imagen' | 'texto';
  image: string | null; image_m: string | null; title: string | null; text: string | null; cta: string | null; link: string;
  color: string | null; slots: string; target: string; starts_at: number | null; ends_at: number | null; weight: number;
  cap: number; status: BannerStatus; months: number; price: number; created_at: number;
};
export type BannerStatus = 'activo' | 'pausado' | 'pendiente' | 'rechazado' | 'terminado';
export const BANNER_STATUS: Record<BannerStatus, string> = {
  activo: 'Al aire', pausado: 'Pausado', pendiente: 'Esperando pago o revisión', rechazado: 'Rechazado', terminado: 'Terminado',
};

const DAY = 864e5;
export const adPrices = (): Record<SlotId, number> => ({
  ...(Object.fromEntries(SLOTS.map((s) => [s.id, s.price])) as Record<SlotId, number>),
  ...getSetting<Partial<Record<SlotId, number>>>('ad_prices', {}),
});

/** Precio de una campaña: suma de los espacios × meses. Segmentar por zona o tipo no cambia el precio. */
export function quote(slots: string[], months: number) {
  const p = adPrices();
  const m = Math.min(12, Math.max(1, Math.round(months)));
  const base = slots.reduce((a, s) => a + (p[s as SlotId] ?? 0), 0) * m;
  const off = m >= 6 ? 0.2 : m >= 3 ? 0.1 : 0;
  return { months: m, base, off, total: Math.round(base * (1 - off)) };
}

export const parseT = (s: string | null): Target => {
  try { return (s ? JSON.parse(s) : {}) as Target; } catch { return {}; }
};
const arr = <T,>(s: string | null): T[] => {
  try { const v = s ? JSON.parse(s) : []; return Array.isArray(v) ? v : []; } catch { return []; }
};
export const slotsOf = (b: Pick<Banner, 'slots'>) => arr<string>(b.slots);

/** Termina las campañas vencidas. Se llama al pedir banners y desde el cron. */
export function expireBanners() {
  db().prepare("UPDATE banners SET status = 'terminado' WHERE status = 'activo' AND ends_at IS NOT NULL AND ends_at < ?").run(now());
}

const hourAR = () => Number(new Date().toLocaleString('en-US', { timeZone: 'America/Argentina/Mendoza', hour: 'numeric', hour12: false })) % 24;

export type Ctx = { slot: SlotId; zonas: string[]; op?: string; tipo?: string; prop?: number; device?: 'celu' | 'compu' };

/** Un banner entra si está al aire en ese espacio y su segmentación coincide con lo que está mirando la persona. */
function fits(t: Target, c: Ctx) {
  if (t.zonas?.length && !c.zonas.some((z) => t.zonas!.includes(z))) return false;
  if (t.ops?.length && c.op && !t.ops.includes(c.op)) return false;
  if (t.tipos?.length && c.tipo && !t.tipos.includes(c.tipo)) return false;
  if (t.props?.length && (!c.prop || !t.props.includes(c.prop))) return false;
  if (t.device && t.device !== 'todos' && c.device && t.device !== c.device) return false;
  if (t.hours) {
    const h = hourAR(), [a, b] = t.hours;
    if (a <= b ? h < a || h >= b : h < a && h >= b) return false;
  }
  return true;
}

let lastExpire = 0;
export function pickBanners(c: Ctx, n = 1): PublicBanner[] {
  if (now() - lastExpire > 6e4) { expireBanners(); lastExpire = now(); }
  const rows = db().prepare(
    `SELECT * FROM banners WHERE status = 'activo' AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) AND slots LIKE ?`,
  ).all(now(), now(), `%"${c.slot}"%`) as Banner[];
  // Los más específicos (zona, aviso puntual) pesan más: le pagaron a ese público.
  const pool = rows.filter((b) => fits(parseT(b.target), c)).map((b) => {
    const t = parseT(b.target);
    return { b, w: Math.max(1, b.weight) * (t.props?.length ? 3 : t.zonas?.length ? 2 : 1) };
  });
  const out: Banner[] = [];
  while (out.length < n && pool.length) {
    const sum = pool.reduce((a, x) => a + x.w, 0);
    let r = Math.random() * sum, i = 0;
    while (i < pool.length - 1 && (r -= pool[i].w) > 0) i++;
    out.push(pool.splice(i, 1)[0].b);
  }
  return out.map((b) => ({
    id: b.id, kind: b.kind, image: b.image, image_m: b.image_m, title: b.title, text: b.text, cta: b.cta,
    advertiser: b.advertiser, color: b.color, cap: b.cap, ext: /^https?:/i.test(b.link),
  }));
}

const day = (t = now()) => new Date(t - 3 * 36e5).toISOString().slice(0, 10);

export function track(ids: number[], slot: string, what: 'views' | 'clicks') {
  if (!SLOTS.some((s) => s.id === slot)) return;
  const st = db().prepare(
    `INSERT INTO banner_stats (banner_id, day, slot, views, clicks) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(banner_id, day, slot) DO UPDATE SET views = views + excluded.views, clicks = clicks + excluded.clicks`,
  );
  const d = day();
  for (const id of ids.slice(0, 12)) if (Number.isInteger(id) && id > 0) st.run(id, d, slot, what === 'views' ? 1 : 0, what === 'clicks' ? 1 : 0);
}

export type Perf = { views: number; clicks: number };
export function perfByBanner(since = now() - 30 * DAY) {
  const rows = db().prepare('SELECT banner_id, SUM(views) views, SUM(clicks) clicks FROM banner_stats WHERE day >= ? GROUP BY banner_id').all(day(since)) as { banner_id: number; views: number; clicks: number }[];
  return new Map(rows.map((r) => [r.banner_id, { views: r.views, clicks: r.clicks } as Perf]));
}
export function perfBySlot(since = now() - 30 * DAY) {
  const rows = db().prepare('SELECT slot, SUM(views) views, SUM(clicks) clicks FROM banner_stats WHERE day >= ? GROUP BY slot').all(day(since)) as { slot: string; views: number; clicks: number }[];
  return new Map(rows.map((r) => [r.slot, { views: r.views, clicks: r.clicks } as Perf]));
}
export function dailyOf(bannerId: number | null, days = 30) {
  const since = day(now() - (days - 1) * DAY);
  const q = bannerId
    ? db().prepare('SELECT day, SUM(views) views, SUM(clicks) clicks FROM banner_stats WHERE banner_id = ? AND day >= ? GROUP BY day').all(bannerId, since)
    : db().prepare('SELECT day, SUM(views) views, SUM(clicks) clicks FROM banner_stats WHERE day >= ? GROUP BY day').all(since);
  const m = new Map((q as { day: string; views: number; clicks: number }[]).map((r) => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const d = day(now() - (days - 1 - i) * DAY);
    return { day: d, views: m.get(d)?.views ?? 0, clicks: m.get(d)?.clicks ?? 0 };
  });
}
export const ctr = (p?: Perf) => (p && p.views ? ((p.clicks / p.views) * 100).toFixed(1).replace('.', ',') + ' %' : '—');

/** Cuántas campañas hay al aire por espacio, para mostrar ocupación y si queda lugar. */
export function occupancy() {
  const rows = db().prepare("SELECT slots FROM banners WHERE status = 'activo'").all() as { slots: string }[];
  const m = new Map<string, number>();
  for (const r of rows) for (const s of arr<string>(r.slots)) m.set(s, (m.get(s) ?? 0) + 1);
  return m;
}

/** Al pagar (o aprobar el admin) la campaña sale al aire por los meses contratados. */
export function activateBanner(id: number) {
  const b = db().prepare('SELECT * FROM banners WHERE id = ?').get(id) as Banner | undefined;
  if (!b || b.status === 'activo') return;
  const start = Math.max(now(), b.starts_at ?? 0);
  db().prepare("UPDATE banners SET status = 'activo', starts_at = ?, ends_at = ? WHERE id = ?").run(start, start + Math.max(1, b.months) * 30 * DAY, id);
}

/** Guarda la imagen del banner ya recortada y optimizada (WebP, sin datos de la cámara). */
export async function saveBannerImage(input: Buffer, shape: 'wide' | 'square') {
  const id = crypto.randomBytes(9).toString('base64url');
  const dir = path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, 'banners');
  await fs.promises.mkdir(dir, { recursive: true });
  const img = sharp(input, { failOn: 'error', limitInputPixels: 60e6 }).rotate();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new Error('No es una imagen');
  const [w, h] = shape === 'wide' ? [1600, 300] : [800, 800];
  await img.resize({ width: w, height: h, fit: 'cover', position: 'attention' }).webp({ quality: 80 }).toFile(path.join(dir, `${id}.webp`));
  return `/media/banners/${id}.webp`;
}

export async function deleteBannerImages(urls: (string | null)[]) {
  for (const u of urls) {
    const m = u?.match(/^\/media\/banners\/([\w-]+\.webp)$/);
    if (m) await fs.promises.rm(path.join(/*turbopackIgnore: true*/ UPLOAD_DIR, 'banners', m[1]), { force: true });
  }
}

export const safeLink = (s: string) => {
  const v = s.trim();
  if (/^\/[^/]/.test(v)) return v;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch { return ''; }
};
