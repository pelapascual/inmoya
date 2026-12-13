'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { db } from '../db';
import { saveIndex, updateIndices } from '../indices';

export async function refreshIndices() {
  await requireAdmin();
  const st = await updateIndices();
  revalidatePath('/admin/indices');
  redirect(`/admin/indices?ok=${Object.keys(st.err).length ? 'con-errores' : 'actualizado'}`);
}

/** Carga a mano un valor (Casa Propia o cualquier índice si la fuente no responde). */
export async function addIndexValue(fd: FormData) {
  await requireAdmin();
  const kind = String(fd.get('kind'));
  if (!['ipc', 'icl', 'cer', 'casa_propia'].includes(kind)) redirect('/admin/indices');
  let date = String(fd.get('date') || '').trim();
  if (/^\d{4}-\d{2}$/.test(date)) date += '-01';
  if (['ipc', 'casa_propia'].includes(kind)) date = date.slice(0, 7) + '-01';
  const value = Number(String(fd.get('value') || '').replace(/\./g, '').replace(',', '.'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !(value > 0)) redirect('/admin/indices?ok=faltan');
  saveIndex(kind, [{ date, value }], 'manual');
  revalidatePath('/admin/indices');
  redirect('/admin/indices?ok=cargado');
}

export async function deleteIndexValue(fd: FormData) {
  await requireAdmin();
  db().prepare('DELETE FROM g_index WHERE kind = ? AND date = ?').run(String(fd.get('kind')), String(fd.get('date')));
  revalidatePath('/admin/indices');
}
