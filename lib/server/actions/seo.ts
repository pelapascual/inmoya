'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../auth';
import { setSetting } from '../db';
import { ZONES } from '@/lib/data';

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
