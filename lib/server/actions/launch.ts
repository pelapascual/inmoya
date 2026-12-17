'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireBusiness } from '../auth';
import { dropFounder, joinFounder, launch, saveLaunch, type Bonus } from '../launch';
import { db, getSetting, setSetting } from '../db';
import type { GBonus } from '../billing';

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

/**
 * Regalar o bonificar inmoya Gestión a un negocio (también a las cuentas que son solo de Gestión), sin que pague.
 * 100% = de regalo: le queda activa ya, hasta la fecha o sin vencimiento. Menos = paga el abono con ese % menos
 * (en el próximo cobro, o cuando lo contrate). Al vencer la bonificación vuelve al precio normal.
 */
export async function saveGestionGift(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('biz'));
  const b = db().prepare('SELECT settings, gestion_status, gestion_until FROM businesses WHERE id = ?').get(id) as { settings: string; gestion_status: string | null; gestion_until: number | null } | undefined;
  if (!b) redirect('/admin/bonificaciones?ok=falta#gestion');
  const pct = fd.get('gmode') === 'regalo' ? 100 : Math.max(1, Math.min(100, Math.round(Number(fd.get('gpct')) || 0)));
  const raw = String(fd.get('guntil') || '');
  const until = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T23:59:59-03:00`).getTime() : null;
  if (until && until < Date.now()) redirect('/admin/bonificaciones?ok=fecha#gestion');
  const st = JSON.parse(b.settings || '{}');
  st.gbonus = { pct, until, note: String(fd.get('gnote') || '').slice(0, 300), at: Date.now() } satisfies GBonus;
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(st), id);
  if (pct >= 100) db().prepare("UPDATE businesses SET gestion_status = 'cortesia', gestion_until = ? WHERE id = ?").run(until, id);
  revalidatePath('/admin/negocios');
  redirect('/admin/bonificaciones?ok=gestion#gestion');
}

/** Sacarle la Gestión bonificada: si la tenía de regalo, deja de tenerla (lo cargado queda guardado y la puede contratar). */
export async function removeGestionGift(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const b = db().prepare('SELECT settings FROM businesses WHERE id = ?').get(id) as { settings: string } | undefined;
  if (b) { const st = JSON.parse(b.settings || '{}'); delete st.gbonus; db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify(st), id); }
  db().prepare("UPDATE businesses SET gestion_status = 'baja', gestion_until = ? WHERE id = ? AND gestion_status = 'cortesia'").run(Date.now(), id);
  revalidatePath('/admin/negocios');
  redirect('/admin/bonificaciones?ok=gestion-quitada#gestion');
}

/** Sello de inmoya en todas las fotos (prender/apagar). Subir la versión hace que las fotos cambien de dirección y no quede caché vieja. */
export async function toggleWmGlobal(fd: FormData) {
  await requireAdmin();
  const g = { on: true, v: 1, ...getSetting<{ on?: boolean; v?: number }>('wm_global', {}) };
  setSetting('wm_global', { on: fd.get('on') === '1', v: g.v + 1 });
  revalidatePath('/', 'layout');
  redirect('/admin/publicado?ok=sello');
}
