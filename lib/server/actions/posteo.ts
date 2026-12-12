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
  revalidatePath(`/bio/${biz.slug}`);
  revalidatePath(`/inmobiliaria/${biz.slug}`);
}
