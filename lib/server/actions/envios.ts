'use server';
import { redirect } from 'next/navigation';
import { requireAdmin } from '../auth';
import { mailReady } from '../mail';
import {
  GROUPS, deleteDraft, getCampaign, resubscribe, saveDraft, savePaceCfg, sendCampaignTest, setStatus, startCampaign, unsubscribe,
  type GroupId,
} from '../campaigns';
import { ZONES } from '@/lib/data';

const t = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? '').trim().slice(0, n);
const BASE = '/admin/envios';

export async function envioGuardar(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id')) || null;
  const d = {
    subject: t(fd, 'subject', 150), title: t(fd, 'title', 120), body: String(fd.get('body') ?? '').trim().slice(0, 6000),
    button_label: t(fd, 'button_label', 40), button_url: t(fd, 'button_url', 400),
    audience: {
      groups: fd.getAll('groups').map(String).filter((g): g is GroupId => GROUPS.some((x) => x.id === g)),
      zonas: fd.getAll('zonas').map(String).filter((z) => ZONES.some((x) => x.id === z)),
    },
    author: u.email.split('@')[0],
  };
  if (!d.subject || !d.title || !d.body) redirect(`${BASE}?${id ? `id=${id}&editar=1&` : 'nuevo=1&'}e=faltan`);
  if (d.button_url && !/^(https?:\/\/|\/)/.test(d.button_url)) d.button_url = '/' + d.button_url;
  if (!d.button_url) d.button_label = '';
  const nid = saveDraft(id, d);
  redirect(`${BASE}?id=${nid}`);
}

export async function envioPrueba(fd: FormData) {
  const u = await requireAdmin();
  const id = Number(fd.get('id'));
  const c = getCampaign(id);
  if (!c) redirect(BASE);
  const to = t(fd, 'to', 120) || u.email;
  if (!mailReady()) redirect(`${BASE}?id=${id}&e=smtp`);
  const ok = await sendCampaignTest(c, to, u.name);
  redirect(`${BASE}?id=${id}&${ok ? 'prueba=' + encodeURIComponent(to) : 'e=prueba'}`);
}

export async function envioMandar(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  if (fd.get('confirm') !== '1') redirect(`${BASE}?id=${id}&e=confirmar`);
  if (!mailReady()) redirect(`${BASE}?id=${id}&e=smtp`);
  const n = startCampaign(id);
  redirect(`${BASE}?id=${id}&${n ? 'arranco=' + n : 'e=vacio'}`);
}

export async function envioEstado(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const a = String(fd.get('a'));
  if (a === 'borrar') { deleteDraft(id); redirect(BASE); }
  if (a === 'pausar') setStatus(id, 'pausada');
  if (a === 'seguir') setStatus(id, 'enviando');
  if (a === 'cancelar') setStatus(id, 'cancelada');
  redirect(`${BASE}?id=${id}`);
}

export async function envioRitmo(fd: FormData) {
  await requireAdmin();
  savePaceCfg({ porHora: Number(fd.get('porHora')) });
  redirect(`${BASE}?ok=ritmo`);
}

/** El admin vuelve a sumar a alguien que se había dado de baja (porque se lo pidió). */
export async function envioReAlta(fd: FormData) {
  await requireAdmin();
  resubscribe(t(fd, 'email', 120));
  redirect(`${BASE}?ver=bajas&ok=realta`);
}

/** Baja desde el link del mail (con botón, para que los antivirus que abren links no den de baja a nadie). */
export async function bajaEnvios(fd: FormData) {
  const ok = unsubscribe(t(fd, 'e', 120), t(fd, 't', 40));
  redirect(`/mails/baja?listo=${ok ? 1 : 0}`);
}
