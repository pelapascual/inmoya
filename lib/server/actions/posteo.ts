'use server';
import { revalidatePath } from 'next/cache';
import { db } from '../db';
import { requireBusiness } from '../auth';
import { parseJSON } from '../listings';
import { isHex } from '@/lib/posteo';
import { WM_DEFAULT, asPos, wmOf } from '../watermark';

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
  // El logo va en las fotos (abajo a la izquierda): subimos la versión para que aparezca el nuevo.
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  const wm = wmOf(biz.settings);
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, marca: { ...wm, v: wm.v + 1 } }), biz.id);
  revalidatePath('/', 'layout');
  revalidatePath(`/bio/${biz.slug}`);
  revalidatePath(`/inmobiliaria/${biz.slug}`);
}

/** Marca de agua en las fotos del negocio: prender/apagar su logo y dónde va cada logo.
 *  Solo el super admin (entrando como el negocio): el negocio no puede apagarla ni moverla. Cambiar sube la versión. */
export async function saveWatermark(logo: boolean, pos: string, inmoyaPos: string) {
  const { user, biz } = await requireBusiness();
  if (user.role !== 'admin') return { error: 'Solo el equipo de inmoya puede cambiar la marca de agua.' };
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  const prev = wmOf(biz.settings);
  const next = { logo: !!logo, pos: asPos(pos, WM_DEFAULT.pos), inmoyaPos: asPos(inmoyaPos, WM_DEFAULT.inmoyaPos) };
  const changed = next.logo !== prev.logo || next.pos !== prev.pos || next.inmoyaPos !== prev.inmoyaPos;
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, marca: { ...next, v: prev.v + (changed ? 1 : 0) } }), biz.id);
  revalidatePath('/', 'layout');
  return { ok: true };
}

const IG_POST = /^https:\/\/(www\.)?instagram\.com\/(p|reel|tv)\/([\w-]+)/;

/** Sus mejores posteos de Instagram (hasta 6 links), para mostrarlos en su página de inmoya. */
export async function saveIgPosts(_: { ok?: string; error?: string } | undefined, fd: FormData): Promise<{ ok?: string; error?: string }> {
  const { biz } = await requireBusiness();
  const lines = String(fd.get('posts') ?? '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
  const bad = lines.filter((l) => !IG_POST.test(l));
  const posts = [...new Set(lines.map((l) => l.match(IG_POST)).filter(Boolean).map((m) => `https://www.instagram.com/${m![2]}/${m![3]}/`))].slice(0, 6);
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, igPosts: posts }), biz.id);
  revalidatePath(`/inmobiliaria/${biz.slug}`);
  revalidatePath(`/bio/${biz.slug}`);
  revalidatePath('/panel/redes');
  if (bad.length) return { error: `Guardamos ${posts.length}. Estos no parecen links de un posteo o reel: ${bad.slice(0, 3).join(', ')}` };
  return { ok: posts.length ? `Listo: ${posts.length} ${posts.length === 1 ? 'posteo aparece' : 'posteos aparecen'} en tu página.` : 'Sacamos los posteos de tu página.' };
}
