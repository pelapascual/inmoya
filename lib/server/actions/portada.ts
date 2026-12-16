'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, setSetting } from '../db';
import { requireAdmin } from '../auth';
import { HOME_DEFAULT, HOME_SECTIONS, homeOrder, type Featured, type HomeContent, type Service } from '@/lib/home-content';
import { ZONES } from '@/lib/data';

const t = (fd: FormData, k: string, max = 300) => String(fd.get(k) ?? '').trim().slice(0, max);
const on = (fd: FormData, k: string) => fd.get(k) === '1';
const link = (v: string) => (/^(https?:\/\/|\/)/.test(v) ? v : v ? 'https://' + v : '');

function refresh() {
  revalidatePath('/', 'layout');
}

/** Guarda todos los textos de la portada. Un campo vacío vuelve al texto de fábrica (menos en listas). */
export async function saveHome(fd: FormData) {
  await requireAdmin();
  const d = HOME_DEFAULT;
  const or = (v: string, def: string) => v || def;
  const items: Featured[] = [];
  for (let i = 0; i < 6; i++) {
    const title = t(fd, `d${i}_title`, 80);
    if (!title) continue;
    const zone = t(fd, `d${i}_zone`, 20);
    items.push({
      title, kind: t(fd, `d${i}_kind`, 40), where: t(fd, `d${i}_where`, 60), price: t(fd, `d${i}_price`, 40),
      detail: t(fd, `d${i}_detail`, 120), by: t(fd, `d${i}_by`, 60), link: link(t(fd, `d${i}_link`, 300)),
      zone: (ZONES.some((z) => z.id === zone) ? zone : 'ciudad') as Featured['zone'],
    });
  }
  const services: Service[] = [];
  for (let i = 0; i < 8; i++) {
    const title = t(fd, `s${i}_title`, 50);
    if (title) services.push({ title, text: t(fd, `s${i}_text`, 140), cta: t(fd, `s${i}_cta`, 30) || 'Ver más', link: link(t(fd, `s${i}_link`, 300)) });
  }
  const c: HomeContent = {
    hero: {
      title1: or(t(fd, 'h_title1', 60), d.hero.title1), title2: t(fd, 'h_title2', 60), lead: t(fd, 'h_lead', 240),
      hello: or(t(fd, 'h_hello', 120), d.hero.hello), hints: t(fd, 'h_hints', 600).split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6),
    },
    zonas: { title: or(t(fd, 'z_title', 60), d.zonas.title), sub: t(fd, 'z_sub', 160) },
    destacados: { show: on(fd, 'd_show'), title: or(t(fd, 'd_title', 60), d.destacados.title), note: t(fd, 'd_note', 160), items },
    novedades: { show: on(fd, 'n_show'), eyebrow: t(fd, 'n_eyebrow', 40), title: or(t(fd, 'n_title', 80), d.novedades.title) },
    servicios: { show: on(fd, 's_show'), eyebrow: t(fd, 's_eyebrow', 40), title: or(t(fd, 's_title', 80), d.servicios.title), sub: t(fd, 's_sub', 200), items: services },
    vistos: { show: on(fd, 'v_show'), title: or(t(fd, 'v_title', 80), d.vistos.title) },
    puntuados: { show: on(fd, 'p_show'), title: or(t(fd, 'p_title', 80), d.puntuados.title) },
    opiniones: { show: on(fd, 'op_show'), title: or(t(fd, 'op_title', 80), d.opiniones.title) },
    descubri: { show: on(fd, 'r_show'), title: or(t(fd, 'r_title', 80), d.descubri.title) },
    social: {
      instagram: (t(fd, 'ig_user', 60).replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/[/?#].*$/, '')) || d.social.instagram,
      show: on(fd, 'ig_show'),
      posts: t(fd, 'ig_posts', 1000).split(/\s+/).filter((u) => /^https:\/\/(www\.)?instagram\.com\/(p|reel)\/[\w-]+/.test(u)).slice(0, 6),
    },
    sumate: { show: on(fd, 'sm_show'), title: or(t(fd, 'sm_title', 90), d.sumate.title), text: t(fd, 'sm_text', 200), inmoTitle: or(t(fd, 'sm_ititle', 90), d.sumate.inmoTitle), inmoText: t(fd, 'sm_itext', 200) },
    franquicia: { show: on(fd, 'fq_show'), title: or(t(fd, 'fq_title', 80), d.franquicia.title), text: t(fd, 'fq_text', 200) },
    zonas2: { show: on(fd, 'zz_show'), title: or(t(fd, 'zz_title', 80), d.zonas2.title) },
    inmos2: { show: on(fd, 'ii_show'), title: or(t(fd, 'ii_title', 80), d.inmos2.title) },
    negocios: { show: on(fd, 'b_show'), title: or(t(fd, 'b_title', 80), d.negocios.title) },
    temporarios: { show: on(fd, 'tp_show'), eyebrow: t(fd, 'tp_eyebrow', 40), title: or(t(fd, 'tp_title', 80), d.temporarios.title) },
    // Orden: cada fila trae su número de posición; se ordena por ese número.
    orden: { ids: homeOrder(HOME_SECTIONS.map((x, i) => ({ id: x.id, n: Number(fd.get('o_' + x.id)) || 100 + i })).sort((a, b) => a.n - b.n).map((x) => x.id)) },
    inmos: { show: on(fd, 'i_show'), eyebrow: t(fd, 'i_eyebrow', 40), title: or(t(fd, 'i_title', 120), d.inmos.title), text: t(fd, 'i_text', 500), cta: or(t(fd, 'i_cta', 40), d.inmos.cta) },
  };
  setSetting('home_content', c);
  refresh();
  redirect('/admin/portada?ok=1');
}

export async function resetHome() {
  await requireAdmin();
  db().prepare("DELETE FROM settings WHERE key = 'home_content'").run();
  refresh();
  redirect('/admin/portada?ok=reset');
}
