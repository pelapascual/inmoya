'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getSetting, setSetting } from '../db';
import { requireAdmin } from '../auth';
import { ZONES } from '@/lib/data';
import { guiaPath } from '@/lib/seo';
import type { Guias } from '@/lib/guias';

/** Guarda el texto propio de la guía de una zona. Vacío vuelve al texto de fábrica. */
export async function saveGuia(fd: FormData) {
  await requireAdmin();
  const z = ZONES.find((x) => x.id === String(fd.get('zona')));
  if (!z) redirect('/admin/contenido?ver=guias');
  const g = getSetting<Guias>('guias', {});
  g[z.id] = { intro: String(fd.get('intro') ?? '').trim().slice(0, 1500), puntos: String(fd.get('puntos') ?? '').trim().slice(0, 1500) };
  setSetting('guias', g);
  revalidatePath(guiaPath(z.id));
  revalidatePath('/barrios');
  redirect(`/admin/contenido?ver=guias&ok=${z.id}#g-${z.id}`);
}
