'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireBusiness } from '../auth';
import { dropFounder, joinFounder, launch, saveLaunch, type Bonus } from '../launch';
import { db, getSetting, setSetting } from '../db';

export async function becomeFounder() {
  const { biz } = await requireBusiness();
  const ok = joinFounder(biz.id);
  if (ok) revalidatePath('/para-inmobiliarias');
  redirect(ok ? '/panel/plan?ok=fundador' : '/panel/plan?ok=sin-cupo');
}

export async function saveLaunchForm(fd: FormData) {
  await requireAdmin();
  const l = launch();
  const n = (k: string, d: number, max: number) => Math.max(0, Math.min(max, Number(fd.get(k)) || d));
  const until = String(fd.get('founder_until') || '');
  saveLaunch({
    biz_feature: fd.get('biz_feature') === 'on',
    founder_on: fd.get('founder_on') === 'on', founder_cap: n('founder_cap', l.founder_cap, 1000),
    founder_until: /^\d{4}-\d{2}-\d{2}$/.test(until) ? until : l.founder_until,
    founder_pct: n('founder_pct', l.founder_pct, 100), founder_months: n('founder_months', l.founder_months, 60), founder_plan: String(fd.get('founder_plan') || l.founder_plan),
    free_on: fd.get('free_on') === 'on', free_limit: n('free_limit', l.free_limit, 100),
    owner_free_on: fd.get('owner_free_on') === 'on', owner_free_days: n('owner_free_days', l.owner_free_days, 365),
  });
  revalidatePath('/', 'layout');
  redirect('/admin/planes?ok=lanzamiento');
}

export async function removeFounder(fd: FormData) {
  await requireAdmin();
  dropFounder(Number(fd.get('id')));
  redirect('/admin/planes?ok=quitado');
}

/** Bonificar el canon de un negocio (total o %) o pasarlo a canje con % extra. */
export async function saveBonus(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('biz'));
  const b = db().prepare('SELECT settings FROM businesses WHERE id = ?').get(id) as { settings: string } | undefined;
  if (!b) redirect('/admin/bonificaciones?ok=falta');
  const st = JSON.parse(b.settings || '{}');
  const mode = fd.get('mode') === 'canje' ? 'canje' : 'bonif';
  const n = (k: string, max: number) => Math.max(0, Math.min(max, Math.round(Number(fd.get(k)) || 0)));
  const until = String(fd.get('until') || '');
  st.bonus = {
    mode, pct: mode === 'bonif' ? n('pct', 100) || 100 : 0, canje_pct: mode === 'canje' ? n('canje_pct', 500) : 0,
    canje_what: String(fd.get('canje_what') || '').slice(0, 200), note: String(fd.get('note') || '').slice(0, 300),
    until: /^\d{4}-\d{2}-\d{2}$/.test(until) ? new Date(`${until}T23:59:59-03:00`).getTime() : null, at: Date.now(),
  } satisfies Bonus;
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(st), id);
  const plan = String(fd.get('plan') || '');
  // Si le pone un plan, queda activo ya (hasta fin del período bonificado o un mes, y después lo renueva el cierre mensual).
  if (plan) db().prepare('UPDATE businesses SET plan = ?, plan_until = MAX(COALESCE(plan_until, 0), ?) WHERE id = ?').run(plan, st.bonus.until ?? Date.now() + 30 * 864e5, id);
  redirect('/admin/bonificaciones?ok=guardado');
}

export async function removeBonus(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const b = db().prepare('SELECT settings FROM businesses WHERE id = ?').get(id) as { settings: string } | undefined;
  if (b) { const st = JSON.parse(b.settings || '{}'); delete st.bonus; db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(st), id); }
  redirect('/admin/bonificaciones?ok=quitado');
}

/** Sello de inmoya en todas las fotos (prender/apagar). Subir la versión hace que las fotos cambien de dirección y no quede caché vieja. */
export async function toggleWmGlobal(fd: FormData) {
  await requireAdmin();
  const g = { on: true, v: 1, ...getSetting<{ on?: boolean; v?: number }>('wm_global', {}) };
  setSetting('wm_global', { on: fd.get('on') === '1', v: g.v + 1 });
  revalidatePath('/', 'layout');
  redirect('/admin/publicado?ok=sello');
}
