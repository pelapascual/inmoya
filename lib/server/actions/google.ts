'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '../auth';
import { googleCfg, gscInspect, gscSubmitSitemap, parseServiceAccount, saveGoogleCfg } from '../google';
import { SITE_URL } from '@/lib/seo';

const back = (q: string) => redirect('/admin/google?' + q);
const err = (e: unknown) => encodeURIComponent(e instanceof Error ? e.message : String(e)).slice(0, 400);

/** Guarda la clave (archivo .json subido o texto pegado) y el ID de medición G-XXXX. */
export async function saveGoogleConn(fd: FormData) {
  await requireAdmin();
  const c = googleCfg();
  const f = fd.get('file');
  let raw = String(fd.get('json') || '').trim();
  if (!raw && f && typeof f === 'object' && 'text' in f && f.size > 0 && f.size < 20000) raw = await f.text();
  let sa = c.sa;
  if (raw) {
    const p = parseServiceAccount(raw);
    if (!p) back('err=' + encodeURIComponent('Ese archivo no es una clave de cuenta de servicio. Tiene que ser el .json que se descarga en el paso 4.'));
    sa = p!;
  }
  const mid = String(fd.get('mid') || '').trim().toUpperCase();
  const gaMeasurement = /^G-[A-Z0-9]{4,16}$/.test(mid) ? mid : mid ? c.gaMeasurement : undefined;
  if (mid && !gaMeasurement) back('err=' + encodeURIComponent('El ID de medición empieza con G- (por ejemplo G-AB12CD34EF).'));
  // Si cambia la clave, que vuelva a buscar el sitio y la propiedad solo.
  const changed = sa?.client_email !== c.sa?.client_email;
  saveGoogleCfg({ sa, gaMeasurement, gscSite: changed ? undefined : c.gscSite, gaProperty: changed ? undefined : c.gaProperty });
  revalidatePath('/', 'layout');
  back('ok=guardado');
}

export async function disconnectGoogle() {
  await requireAdmin();
  saveGoogleCfg({});
  revalidatePath('/', 'layout');
  back('ok=desconectado');
}

export async function submitSitemap() {
  await requireAdmin();
  try {
    await gscSubmitSitemap();
  } catch (e) {
    back('err=' + err(e));
  }
  back('ok=sitemap');
}

/** Revisa en Google si están indexadas las páginas que se mandan (máx. 20 por vez). */
export async function inspectPages(fd: FormData) {
  await requireAdmin();
  const urls = [...new Set(fd.getAll('url').map(String).concat(String(fd.get('one') || '').trim()).filter(Boolean))]
    .map((u) => (u.startsWith('/') ? SITE_URL + u : u))
    .filter((u) => u.startsWith(SITE_URL))
    .slice(0, 20);
  if (!urls.length) back('err=' + encodeURIComponent('Escribí una dirección de inmoya.com.ar.'));
  try {
    for (const u of urls) await gscInspect(u);
  } catch (e) {
    back('err=' + err(e));
  }
  back('ok=indice#indice');
}
