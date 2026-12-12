'use server';
import { revalidatePath } from 'next/cache';
import { db } from '../db';
import { requireAdmin } from '../auth';
import { markSent } from '../alerts';
import { markWatchSent } from '../watches';

export async function alertSent(fd: FormData) {
  await requireAdmin();
  markSent(Number(fd.get('a')), Number(fd.get('l')));
  revalidatePath('/admin/alertas');
}

export async function alertStatus(fd: FormData) {
  await requireAdmin();
  const to = fd.get('to') === 'activa' ? 'activa' : 'baja';
  db().prepare('UPDATE alerts SET status = ? WHERE id = ?').run(to, Number(fd.get('id')));
  revalidatePath('/admin/alertas');
}

export async function watchSent(fd: FormData) {
  await requireAdmin();
  markWatchSent(Number(fd.get('id')));
  revalidatePath('/admin/alertas');
}
