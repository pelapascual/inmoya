'use server';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, now } from '../db';
import { requireBusiness } from '../auth';
import { parseJSON, PUBLIC_OFFSET } from '../listings';
import { deletePhotos, savePhoto } from '../photos';
import { safeFetch } from '../fetch';
import { fromPage, fromRecord, fromText, parseCSV } from '../importers';
import { logImport, syncFeed, upsertDraft, type HeldPhoto } from '../importSync';
import type { FormState } from './auth';
import { IMPORT_CONSENT_TEXT, IMPORT_CONSENT_VERSION } from '@/lib/importConsent';

const OFF = 'El importador no está habilitado para tu negocio. Si lo necesitás, escribinos y lo revisamos.';
const NO_CONSENT = 'Para importar tenés que marcar la casilla y hacerte cargo de lo que importás (fotos y textos).';

/** Negocio con el importador habilitado (el super admin lo puede apagar por negocio). */
async function importer() {
  const r = await requireBusiness();
  if (r.biz.import_off) return { ...r, off: true as const };
  return { ...r, off: false as const };
}

/** Guarda quién aceptó, cuándo, desde dónde y qué texto exacto. Devuelve false si no marcó la casilla. */
async function consent(fd: FormData, bizId: number, userId: number, method: string) {
  if (fd.get('acepto') !== 'on') return false;
  const h = await headers();
  const ip = h.get('cf-connecting-ip') ?? h.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  db().prepare('INSERT INTO import_consents (business_id, user_id, method, version, text, ip, ts) VALUES (?,?,?,?,?,?,?)')
    .run(bizId, userId, method, IMPORT_CONSENT_VERSION, IMPORT_CONSENT_TEXT, ip, now());
  return true;
}

export async function importCSV(_: FormState, fd: FormData): Promise<FormState> {
  const { biz, user, off } = await importer();
  if (off) return { error: OFF };
  const f = fd.get('file');
  let text = String(fd.get('text') || '');
  if (f instanceof File && f.size) {
    if (f.size > 10e6) return { error: 'La planilla pesa más de 10 MB.' };
    text = await f.text();
  }
  if (!text.trim()) return { error: 'Subí la planilla (CSV) o pegá su contenido.' };
  const rows = parseCSV(text).slice(0, 500);
  if (!rows.length) return { error: 'No encontramos filas. La primera fila tiene que tener los nombres de las columnas.' };
  if (!(await consent(fd, biz.id, user.id, 'planilla'))) return { error: NO_CONSENT };
  let n = 0;
  for (const r of rows) {
    const d = fromRecord(r);
    if (!d.price && !d.title && !d.description) continue;
    await upsertDraft(biz.id, d, 'planilla');
    n++;
  }
  logImport(biz.id, 'Planilla', `${n} propiedades cargadas como borrador`);
  redirect(`/panel/importar?m=planilla&ok=${n}`);
}

export async function saveFeed(_: FormState, fd: FormData): Promise<FormState> {
  const { biz, user, off } = await importer();
  const url = String(fd.get('feedUrl') || '').trim();
  if (off && url) return { error: OFF };
  if (url && !/^https?:\/\/\S+$/.test(url)) return { error: 'Pegá la dirección completa del feed (empieza con https://).' };
  if (url && !(await consent(fd, biz.id, user.id, 'feed'))) return { error: NO_CONSENT };
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, feedUrl: url || undefined }), biz.id);
  if (!url) return { ok: 'Feed desconectado.' };
  const msg = await syncFeed(biz.id);
  return { ok: `Feed guardado y sincronizado: ${msg}. Se vuelve a sincronizar solo todos los días.` };
}

export async function importLink(_: FormState, fd: FormData): Promise<FormState> {
  const { biz, user, off } = await importer();
  if (off) return { error: OFF };
  const url = String(fd.get('url') || '').trim();
  if (!/^https?:\/\/\S+$/.test(url)) return { error: 'Pegá el link completo del aviso.' };
  if (!(await consent(fd, biz.id, user.id, 'link'))) return { error: NO_CONSENT };
  const r = await safeFetch(url, { maxBytes: 6e6 });
  if (!r) return { error: 'No pudimos abrir ese link. Algunos portales bloquean la lectura: probá copiando el texto en "Pegar texto".' };
  const d = fromPage(r.body.toString('utf8'), r.url);
  const res = await upsertDraft(biz.id, d, 'link');
  logImport(biz.id, new URL(r.url).hostname.replace(/^www\./, ''), `${d.title ?? 'Aviso'} → borrador${d.missing.length ? ' (falta: ' + d.missing.join(', ') + ')' : ''}`);
  redirect(`/panel/propiedades/${res.id}?importada=1`);
}

export async function importText(_: FormState, fd: FormData): Promise<FormState> {
  const { biz, user, off } = await importer();
  if (off) return { error: OFF };
  const text = String(fd.get('text') || '').trim();
  if (text.length < 20) return { error: 'Pegá el texto completo del aviso.' };
  if (!(await consent(fd, biz.id, user.id, 'texto'))) return { error: NO_CONSENT };
  const d = fromText(text.slice(0, 5000));
  const res = await upsertDraft(biz.id, d, 'texto');
  logImport(biz.id, 'Texto pegado', `Borrador creado${d.missing.length ? ' (falta: ' + d.missing.join(', ') + ')' : ''}`);
  redirect(`/panel/propiedades/${res.id}?importada=1`);
}

export async function syncNow() {
  const { biz, off } = await importer();
  if (!off) await syncFeed(biz.id);
  redirect('/panel/importar?m=feed');
}

/**
 * Fotos en pausa (importadas de un portal que les pone su marca de agua): la inmobiliaria la cambia por la original,
 * la borra o confirma que no tiene marca. Solo las que pasan por acá se publican.
 */
export async function heldPhoto(fd: FormData) {
  const { biz } = await requireBusiness();
  const id = Number(fd.get('id'));
  const u = String(fd.get('u') || '');
  const what = String(fd.get('do') || '');
  const back = `/panel/propiedades/${id}`;
  const l = db().prepare('SELECT photos, photos_held FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as { photos: string; photos_held: string } | undefined;
  if (!l) redirect('/panel');
  const held = parseJSON<HeldPhoto[]>(l.photos_held, []);
  if (!held.some((h) => h.u === u)) redirect(back);
  const photos = parseJSON<string[]>(l.photos, []);
  let add: string | null = null;
  if (what === 'cambiar') {
    const f = fd.get('file');
    if (!(f instanceof File) || !f.size) redirect(`${back}?foto=falta`);
    if (f.size > 20e6) redirect(`${back}?foto=pesada`);
    try { add = await savePhoto(biz.id, Buffer.from(await f.arrayBuffer())); } catch { redirect(`${back}?foto=mala`); }
  } else if (what === 'usar') add = u;
  else if (what !== 'borrar') redirect(back);
  const rest = held.filter((h) => h.u !== u);
  db().prepare('UPDATE listings SET photos = ?, photos_held = ?, updated_at = ? WHERE id = ?')
    .run(JSON.stringify(add && photos.length < 30 ? [...photos, add] : photos), JSON.stringify(rest), now(), id);
  if (what !== 'usar') await deletePhotos([u]);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  redirect(`${back}?foto=${what}`);
}
