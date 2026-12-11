'use server';
import { redirect } from 'next/navigation';
import { db } from '../db';
import { requireBusiness } from '../auth';
import { parseJSON } from '../listings';
import { safeFetch } from '../fetch';
import { fromPage, fromRecord, fromText, parseCSV } from '../importers';
import { logImport, syncFeed, upsertDraft } from '../importSync';
import type { FormState } from './auth';

export async function importCSV(_: FormState, fd: FormData): Promise<FormState> {
  const { biz } = await requireBusiness();
  const f = fd.get('file');
  let text = String(fd.get('text') || '');
  if (f instanceof File && f.size) {
    if (f.size > 10e6) return { error: 'La planilla pesa más de 10 MB.' };
    text = await f.text();
  }
  if (!text.trim()) return { error: 'Subí la planilla (CSV) o pegá su contenido.' };
  const rows = parseCSV(text).slice(0, 500);
  if (!rows.length) return { error: 'No encontramos filas. La primera fila tiene que tener los nombres de las columnas.' };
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
  const { biz } = await requireBusiness();
  const url = String(fd.get('feedUrl') || '').trim();
  if (url && !/^https?:\/\/\S+$/.test(url)) return { error: 'Pegá la dirección completa del feed (empieza con https://).' };
  const s = parseJSON<Record<string, unknown>>(biz.settings, {});
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, feedUrl: url || undefined }), biz.id);
  if (!url) return { ok: 'Feed desconectado.' };
  const msg = await syncFeed(biz.id);
  return { ok: `Feed guardado y sincronizado: ${msg}. Se vuelve a sincronizar solo todos los días.` };
}

export async function importLink(_: FormState, fd: FormData): Promise<FormState> {
  const { biz } = await requireBusiness();
  const url = String(fd.get('url') || '').trim();
  if (!/^https?:\/\/\S+$/.test(url)) return { error: 'Pegá el link completo del aviso.' };
  if (fd.get('owner') !== 'on') return { error: 'Confirmá que sos el anunciante de ese aviso.' };
  const r = await safeFetch(url, { maxBytes: 6e6 });
  if (!r) return { error: 'No pudimos abrir ese link. Algunos portales bloquean la lectura: probá copiando el texto en "Pegar texto".' };
  const d = fromPage(r.body.toString('utf8'), r.url);
  const res = await upsertDraft(biz.id, d, 'link');
  logImport(biz.id, new URL(r.url).hostname.replace(/^www\./, ''), `${d.title ?? 'Aviso'} → borrador${d.missing.length ? ' (falta: ' + d.missing.join(', ') + ')' : ''}`);
  redirect(`/panel/propiedades/${res.id}?importada=1`);
}

export async function importText(_: FormState, fd: FormData): Promise<FormState> {
  const { biz } = await requireBusiness();
  const text = String(fd.get('text') || '').trim();
  if (text.length < 20) return { error: 'Pegá el texto completo del aviso.' };
  const d = fromText(text.slice(0, 5000));
  const res = await upsertDraft(biz.id, d, 'texto');
  logImport(biz.id, 'Texto pegado', `Borrador creado${d.missing.length ? ' (falta: ' + d.missing.join(', ') + ')' : ''}`);
  redirect(`/panel/propiedades/${res.id}?importada=1`);
}

export async function syncNow() {
  const { biz } = await requireBusiness();
  await syncFeed(biz.id);
  redirect('/panel/importar?m=feed');
}
