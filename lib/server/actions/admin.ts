'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, getSetting, now, setSetting, slugify } from '../db';
import { requireAdmin } from '../auth';
import { PUBLIC_OFFSET } from '../listings';
import { DEFAULT_PLANS, PLAN_IDS, planRefresh, type Plan } from '@/lib/plans';
import type { FormState } from './auth';

export async function moderate(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const ok = fd.get('ok') === '1';
  const reason = String(fd.get('reason') || '').trim().slice(0, 200) || 'No cumple las reglas de publicación.';
  if (ok) db().prepare("UPDATE listings SET status = 'activa', published_at = COALESCE(published_at, ?), reject_reason = NULL, updated_at = ? WHERE id = ?").run(now(), now(), id);
  else db().prepare("UPDATE listings SET status = 'rechazada', reject_reason = ?, updated_at = ? WHERE id = ?").run(reason, now(), id);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  revalidatePath('/admin/moderacion');
}

export async function updateBusiness(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const field = String(fd.get('field'));
  const value = String(fd.get('value'));
  if (field === 'plan' && (PLAN_IDS as string[]).includes(value)) db().prepare('UPDATE businesses SET plan = ? WHERE id = ?').run(value, id);
  if (field === 'verified') {
    db().prepare('UPDATE businesses SET verified = ? WHERE id = ?').run(value === '1' ? 1 : 0, id);
    // Al verificar, lo que estaba esperando revisión sale publicado.
    if (value === '1') db().prepare("UPDATE listings SET status = 'activa', published_at = COALESCE(published_at, ?) WHERE business_id = ? AND status = 'revision'").run(now(), id);
  }
  if (field === 'status' && ['activo', 'suspendido'].includes(value)) db().prepare('UPDATE businesses SET status = ? WHERE id = ?').run(value, id);
  revalidatePath('/admin/negocios');
}

export async function viewAs(fd: FormData) {
  await requireAdmin();
  (await cookies()).set('iy_as', String(Number(fd.get('id'))), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
  const next = String(fd.get('next') || '');
  redirect(/^\/panel(\/[\w/-]*)?$/.test(next) ? next : '/panel');
}

/** Todo lo publicado: pausar, volver a activar o bajar una propiedad desde el super admin. */
export async function adminListing(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  const back = String(fd.get('back') || '/admin/publicado');
  if (['activa', 'pausada', 'rechazada'].includes(to)) {
    db().prepare(`UPDATE listings SET status = ?, reject_reason = ?, published_at = CASE WHEN ? = 'activa' THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?`)
      .run(to, to === 'rechazada' ? 'La bajó el equipo de inmoya.' : null, to, now(), now(), id);
  }
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  redirect(back.startsWith('/admin/publicado') ? back : '/admin/publicado');
}

export async function updateRegion(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const status = String(fd.get('status'));
  if (['activa', 'beta', 'pronto', 'pausada'].includes(status)) db().prepare('UPDATE regions SET status = ? WHERE id = ?').run(status, id);
  const manager = fd.get('manager');
  if (manager != null) db().prepare('UPDATE regions SET manager = ? WHERE id = ?').run(String(manager).slice(0, 60) || null, id);
  revalidatePath('/admin/regiones');
}

export async function addRegion(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parent = Number(fd.get('parent')) || null;
  const name = String(fd.get('name') || '').trim().slice(0, 60);
  if (name.length < 2) return { error: 'Poné el nombre.' };
  const level = parent ? ((db().prepare('SELECT level FROM regions WHERE id = ?').get(parent) as { level: string } | undefined)?.level === 'country' ? 'province' : 'region') : 'country';
  const slug = level === 'country' ? String(fd.get('code') || '').toLowerCase().slice(0, 2) || slugify(name).slice(0, 2) : slugify(name);
  try {
    db().prepare('INSERT INTO regions (parent_id, level, slug, name, status, currency) VALUES (?,?,?,?,?,?)').run(parent, level, slug, name, 'pronto', String(fd.get('currency') || '') || null);
  } catch {
    return { error: 'Ya existe un lugar con ese nombre en ese nivel.' };
  }
  revalidatePath('/admin/regiones');
  return { ok: `${name} agregado como "pronto". Activalo cuando haya inmobiliarias.` };
}

export async function savePlans(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS).map((p) => {
    const n = (k: string) => {
      const v = String(fd.get(`${p.id}_${k}`) ?? '').replace(/[^\d]/g, '');
      return v === '' ? null : Number(v);
    };
    return { ...p, price: n('price') ?? p.price, limit: fd.get(`${p.id}_limit`) === '' ? null : n('limit') ?? p.limit, featured: n('featured') ?? p.featured, refresh: n('refresh') ?? planRefresh(p) };
  });
  setSetting('plans', plans);
  setSetting('promo', String(fd.get('promo') || '').slice(0, 300));
  setSetting('unverified_cap', Math.max(0, Number(fd.get('unverified_cap')) || 5));
  return { ok: 'Planes guardados. Los cambios de precio rigen para altas y renovaciones nuevas.' };
}
