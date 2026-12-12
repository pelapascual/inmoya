'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { actualizador, releases } from '../updater';

/** Baja e instala la versión elegida. La app se reinicia sola al terminar. */
export async function instalarVersion(fd: FormData) {
  await requireAdmin();
  const tag = String(fd.get('tag') || '');
  const a = actualizador();
  if (!a) redirect('/admin/actualizar?ok=sin-hosting');
  const { list } = await releases();
  const r = list.find((x) => x.tag === tag);
  if (!r?.url) redirect('/admin/actualizar?ok=no-encontrada');
  // Se lanza y se responde enseguida: la página va mostrando el avance.
  a.actualizar(r.url, r.tag).catch(() => {});
  redirect('/admin/actualizar?ok=instalando');
}

export async function volverVersionAnterior() {
  await requireAdmin();
  const a = actualizador();
  if (!a) redirect('/admin/actualizar?ok=sin-hosting');
  let err = '';
  try { a.volverAtras(); } catch (e) { err = e instanceof Error ? e.message : String(e); }
  redirect('/admin/actualizar?ok=' + (err ? 'error-atras' : 'volviendo'));
}

export async function reiniciarSitio() {
  await requireAdmin();
  const a = actualizador();
  if (!a) redirect('/admin/actualizar?ok=sin-hosting');
  a.reiniciar();
  redirect('/admin/actualizar?ok=reiniciando');
}
