'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, now, setSetting } from '../db';
import { requireAdmin, requireBusiness } from '../auth';
import { createCharge } from '../billing';
import { activateBanner, deleteBannerImages, quote, safeLink, saveBannerImage, type Banner } from '../banners';
import { SLOTS, type Target } from '@/lib/ad-slots';
import { ZONES } from '@/lib/data';
import { TIPO_IDS } from '@/lib/tipos';
import { PUBLIC_OFFSET } from '../listings';

type St = { error?: string; ok?: string } | undefined;
const DAY = 864e5;
const s = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? '').trim().slice(0, max);
const list = (fd: FormData, k: string, ok: string[]) => fd.getAll(k).map(String).filter((v) => ok.includes(v));
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T00:00:00-03:00').getTime() : null);

/** Lee el formulario de banner (el mismo para el super admin y para el negocio). */
async function read(fd: FormData, prev?: Banner) {
  const slots = list(fd, 'slots', SLOTS.map((x) => x.id));
  const kind = fd.get('kind') === 'texto' ? 'texto' : 'imagen';
  const props = s(fd, 'props', 400).split(/[\s,;]+/).map((x) => Number(x.replace(/\D/g, ''))).filter((n) => n > 0)
    .map((n) => (n < PUBLIC_OFFSET ? n + PUBLIC_OFFSET : n)).slice(0, 40);
  const hf = fd.get('h_from'), ht = fd.get('h_to');
  const target: Target = {
    zonas: list(fd, 'zonas', ZONES.map((z) => z.id)),
    ops: list(fd, 'ops', ['venta', 'alquiler', 'temporario']),
    tipos: list(fd, 'tipos', TIPO_IDS),
    props,
    device: (['celu', 'compu'].includes(String(fd.get('device'))) ? fd.get('device') : 'todos') as Target['device'],
    hours: hf && ht && String(hf) !== String(ht) ? [Number(hf) % 24, Number(ht) % 24] : null,
  };
  const v = {
    name: s(fd, 'name', 80), advertiser: s(fd, 'advertiser', 80), kind, title: s(fd, 'title', 120) || null,
    text: s(fd, 'text', 200) || null, cta: s(fd, 'cta', 30) || null, link: safeLink(s(fd, 'link', 500)),
    color: /^#[0-9a-f]{6}$/i.test(s(fd, 'color')) ? s(fd, 'color') : null, slots, target,
    months: Math.min(12, Math.max(1, Number(fd.get('months')) || 1)), image: prev?.image ?? null, image_m: prev?.image_m ?? null,
  };
  if (!v.slots.length) return { error: 'Elegí al menos un espacio.' } as const;
  if (!v.link) return { error: 'Poné el link a donde va la gente al tocar el banner (tu web, WhatsApp, Instagram o una página de inmoya).' } as const;
  try {
    const f = fd.get('image'), m = fd.get('image_m');
    if (f instanceof File && f.size) { if (f.size > 12e6) throw new Error(); v.image = await saveBannerImage(Buffer.from(await f.arrayBuffer()), 'wide'); }
    if (m instanceof File && m.size) { if (m.size > 12e6) throw new Error(); v.image_m = await saveBannerImage(Buffer.from(await m.arrayBuffer()), 'square'); }
  } catch {
    return { error: 'No pudimos leer la imagen. Probá con un JPG o PNG de menos de 12 MB.' } as const;
  }
  const onlyBar = v.slots.every((x) => x === 'barra');
  if (v.kind === 'imagen' && !onlyBar && !v.image && !v.image_m) return { error: 'Subí la imagen del banner, o elegí "Solo texto" y lo armamos con tus colores.' } as const;
  if ((v.kind === 'texto' || onlyBar) && !v.title && !v.text) return { error: 'Escribí el título o el texto del anuncio.' } as const;
  return { v } as const;
}

export async function adminSaveBanner(_: St, fd: FormData): Promise<St> {
  await requireAdmin();
  const id = Number(fd.get('id')) || 0;
  const prev = id ? (db().prepare('SELECT * FROM banners WHERE id = ?').get(id) as Banner | undefined) : undefined;
  const r = await read(fd, prev);
  if ('error' in r) return { error: r.error };
  const v = r.v;
  if (!v.advertiser) return { error: 'Falta el nombre del anunciante.' };
  const bizId = Number(fd.get('business_id')) || null;
  const starts = date(s(fd, 'starts')) ?? now();
  const ends = date(s(fd, 'ends')) ?? starts + v.months * 30 * DAY;
  const charge = fd.get('charge') === 'on' && bizId;
  const status = charge ? 'pendiente' : fd.get('status') === 'pausado' ? 'pausado' : 'activo';
  const price = Number(String(fd.get('price') || '').replace(/\D/g, '')) || quote(v.slots, v.months).total;
  const cols = [v.name || v.advertiser, bizId, v.advertiser, v.kind, v.image, v.image_m, v.title, v.text, v.cta, v.link, v.color,
    JSON.stringify(v.slots), JSON.stringify(v.target), starts, ends + DAY - 1, Math.min(10, Math.max(1, Number(fd.get('weight')) || 1)),
    Math.max(0, Number(fd.get('cap')) || 0), v.months, price];
  let bid = id;
  if (prev) {
    db().prepare(`UPDATE banners SET name=?, business_id=?, advertiser=?, kind=?, image=?, image_m=?, title=?, text=?, cta=?, link=?, color=?, slots=?, target=?,
      starts_at=?, ends_at=?, weight=?, cap=?, months=?, price=? WHERE id = ?`).run(...cols, id);
    await deleteBannerImages([prev.image, prev.image_m].filter((u) => u !== v.image && u !== v.image_m));
  } else {
    bid = Number(db().prepare(`INSERT INTO banners (name, business_id, advertiser, kind, image, image_m, title, text, cta, link, color, slots, target,
      starts_at, ends_at, weight, cap, months, price, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...cols, status, now()).lastInsertRowid);
    if (charge) createCharge({ bizId: bizId!, kind: 'publicidad', concept: `Publicidad · ${v.name || v.advertiser} · ${v.months} ${v.months > 1 ? 'meses' : 'mes'}`, amount: price, meta: { banner: bid } });
  }
  revalidatePath('/admin/banners');
  redirect(`/admin/banners?ok=${prev ? 'editado' : charge ? 'cobro' : 'creado'}`);
}

export async function bannerStatus(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  if (to === 'activo') {
    const b = db().prepare('SELECT status, ends_at FROM banners WHERE id = ?').get(id) as { status: string; ends_at: number | null } | undefined;
    if (b?.status === 'pendiente' || b?.status === 'terminado' || (b?.ends_at && b.ends_at < now())) {
      db().prepare("UPDATE banners SET status = 'pausado', starts_at = NULL WHERE id = ?").run(id);
      activateBanner(id);
    } else db().prepare("UPDATE banners SET status = 'activo' WHERE id = ?").run(id);
  } else if (['pausado', 'rechazado', 'terminado'].includes(to)) db().prepare('UPDATE banners SET status = ? WHERE id = ?').run(to, id);
  revalidatePath('/admin/banners');
}

export async function deleteBanner(fd: FormData) {
  await requireAdmin();
  const b = db().prepare('SELECT * FROM banners WHERE id = ?').get(Number(fd.get('id'))) as Banner | undefined;
  if (!b) return;
  db().prepare('DELETE FROM banners WHERE id = ?').run(b.id);
  await deleteBannerImages([b.image, b.image_m]);
  revalidatePath('/admin/banners');
  redirect('/admin/banners?ok=borrado');
}

export async function saveAdPrices(fd: FormData) {
  await requireAdmin();
  const out: Record<string, number> = {};
  for (const sl of SLOTS) {
    const n = Number(String(fd.get(sl.id) || '').replace(/\D/g, ''));
    if (n > 0) out[sl.id] = n;
  }
  setSetting('ad_prices', out);
  setSetting('ads_libre', fd.get('libre') === '1');
  revalidatePath('/admin/banners');
  redirect('/admin/banners?tab=espacios&ok=precios');
}

/** El negocio arma su campaña y la paga por alias; sale al aire sola cuando se aprueba el pago. */
export async function requestBanner(_: St, fd: FormData): Promise<St> {
  const { biz } = await requireBusiness();
  const r = await read(fd);
  if ('error' in r) return { error: r.error };
  const v = r.v;
  const q = quote(v.slots, v.months);
  const bid = Number(db().prepare(`INSERT INTO banners (name, business_id, advertiser, kind, image, image_m, title, text, cta, link, color, slots, target,
    months, price, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pendiente',?)`).run(
    v.name || `Campaña de ${biz.name}`, biz.id, biz.name, v.kind, v.image, v.image_m, v.title, v.text, v.cta, v.link, v.color,
    JSON.stringify(v.slots), JSON.stringify(v.target), v.months, q.total, now()).lastInsertRowid);
  const cid = createCharge({ bizId: biz.id, kind: 'publicidad', concept: `Publicidad · ${v.slots.length} ${v.slots.length > 1 ? 'espacios' : 'espacio'} · ${v.months} ${v.months > 1 ? 'meses' : 'mes'}`, amount: q.total, meta: { banner: bid }, dueDays: 5 });
  redirect(`/panel/pagos?c=${cid}`);
}
