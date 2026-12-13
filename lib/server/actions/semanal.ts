'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { saveWeeklyCfg, sendWeeklyBiz, sendWeeklyClients, unsubscribe } from '../weekly';

export async function saveSemanal(fd: FormData) {
  await requireAdmin();
  saveWeeklyCfg({ clientes: fd.get('clientes') === 'on', negocios: fd.get('negocios') === 'on' });
  redirect('/admin/semanal?ok=guardado');
}

export async function sendSemanalNow(fd: FormData) {
  await requireAdmin();
  const a = String(fd.get('a'));
  const n = a === 'negocios' ? await sendWeeklyBiz() : await sendWeeklyClients();
  redirect(`/admin/semanal?ok=enviado&n=${n}&a=${a}`);
}

/** Baja del resumen semanal (con botón, para que los antivirus del mail que abren links no den de baja a nadie). */
export async function bajaSemanal(fd: FormData) {
  const e = String(fd.get('e') || '').slice(0, 120);
  const ok = unsubscribe(e, String(fd.get('t') || '').slice(0, 40));
  redirect(`/semana/baja?listo=${ok ? 1 : 0}`);
}
