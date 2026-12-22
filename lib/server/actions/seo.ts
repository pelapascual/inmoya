'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../auth';
import { setSetting } from '../db';
import { ZONES } from '@/lib/data';
import { REDES } from '../seo-settings';

/** Acepta el código solo, o la etiqueta entera que da Google (<meta name="google-site-verification" content="...">). */
export async function saveGoogle(fd: FormData) {
  await requireAdmin();
  const raw = String(fd.get('google') || '').trim();
  const code = (/content=["']([^"']+)["']/.exec(raw)?.[1] ?? raw).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 120);
  setSetting('seo_google', code);
  revalidatePath('/');
  redirect('/admin/seo?ok=google');
}

export async function saveZoneTexts(fd: FormData) {
  await requireAdmin();
  const out: Record<string, string> = {};
  for (const z of ZONES) {
    const t = String(fd.get('z_' + z.id) || '').trim().slice(0, 1200);
    if (t) out[z.id] = t;
  }
  setSetting('seo_zonas', out);
  revalidatePath('/venta', 'layout');
  revalidatePath('/alquiler', 'layout');
  redirect('/admin/seo?ok=textos');
}

/** Código de Bing Webmaster Tools (la etiqueta <meta name="msvalidate.01" ...> o el código solo). */
export async function saveBing(fd: FormData) {
  await requireAdmin();
  const raw = String(fd.get('bing') || '').trim();
  const code = (/content=["']([^"']+)["']/.exec(raw)?.[1] ?? raw).replace(/[^A-Za-z0-9_\-]/g, '').slice(0, 120);
  setSetting('seo_bing', code);
  revalidatePath('/');
  redirect('/admin/seo?ok=bing');
}

export async function saveRedes(fd: FormData) {
  await requireAdmin();
  const out: Record<string, string> = {};
  for (const r of REDES) {
    const u = String(fd.get('r_' + r.id) || '').trim().slice(0, 300);
    if (/^https:\/\/[^\s"<>]+$/.test(u)) out[r.id] = u;
  }
  setSetting('seo_redes', out);
  revalidatePath('/');
  redirect('/admin/seo?ok=redes');
}
