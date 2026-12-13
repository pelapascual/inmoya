'use server';
import { revalidatePath } from 'next/cache';
import { db } from '../db';
import { requireBusiness } from '../auth';
import { parseJSON } from '../listings';
import { isHex } from '@/lib/posteo';

/** Color de marca para los posteos de Instagram (queda guardado en el negocio). */
export async function saveBrandColor(color: string) {
  const { biz } = await requireBusiness();
  if (!isHex(color)) return;
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, igColor: color.toLowerCase() }), biz.id);
}

/** Logo del negocio: una foto ya subida por /api/panel/photo (o null para sacarlo). */
export async function saveLogo(url: string | null) {
  const { biz } = await requireBusiness();
  if (url !== null && !new RegExp(`^/media/${biz.id}/[\\w-]+$`).test(url)) return;
  db().prepare('UPDATE businesses SET logo = ? WHERE id = ?').run(url, biz.id);
  // Si usa marca de agua, el logo nuevo tiene que aparecer en las fotos: subimos la versión.
  const s = parseJSON<Record<string, unknown> & { wm?: { on?: boolean; v?: number; pos?: string } }>(biz.settings, {});
  if (s.wm?.on) {
    db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, wm: { ...s.wm, v: (s.wm.v ?? 1) + 1 } }), biz.id);
    revalidatePath('/', 'layout');
  }
  revalidatePath(`/bio/${biz.slug}`);
  revalidatePath(`/inmobiliaria/${biz.slug}`);
}

/** Marca de agua en las fotos del negocio: prender/apagar y dónde va. Cambiar sube la versión (las fotos públicas cambian de dirección). */
export async function saveWatermark(on: boolean, pos: string) {
  const { biz } = await requireBusiness();
  const s = parseJSON<Record<string, unknown> & { wm?: { on?: boolean; v?: number; pos?: string } }>(biz.settings, {});
  const p = pos === 'bl' || pos === 'c' ? pos : 'br';
  const prev = s.wm ?? {};
  const v = (prev.v ?? 1) + (prev.on !== on || prev.pos !== p ? 1 : 0);
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, wm: { on, v, pos: p } }), biz.id);
  revalidatePath('/', 'layout');
}
