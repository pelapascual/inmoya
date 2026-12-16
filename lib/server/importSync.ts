import 'server-only';
import { db, now } from './db';
import { parseJSON } from './listings';
import { savePhotoFromUrl } from './photos';
import { safeFetch } from './fetch';
import { fromRecord, parseCSV, parseXML, type Draft } from './importers';
import { cleanImportedText, watermarkSource } from '@/lib/importClean';

/** Foto en pausa: la bajamos de un portal que pone su marca de agua y no se publica hasta que la inmobiliaria decida. */
export type HeldPhoto = { u: string; from: string };

export function logImport(bizId: number, source: string, result: string) {
  db().prepare('INSERT INTO imports (business_id, ts, source, result) VALUES (?,?,?,?)').run(bizId, now(), source, result);
}

async function downloadPhotos(bizId: number, urls: string[], pageUrl?: string) {
  // Hasta 40 fotos, de a 4 en paralelo, respetando el orden del aviso.
  const list = urls.slice(0, 40);
  const res: (string | null)[] = new Array(list.length).fill(null);
  let i = 0;
  const worker = async () => { while (i < list.length) { const k = i++; res[k] = await savePhotoFromUrl(bizId, list[k]).catch(() => null); } };
  await Promise.all([worker(), worker(), worker(), worker()]);
  // Las que vienen de un portal con marca de agua van aparte, en pausa.
  const photos: string[] = [];
  const held: HeldPhoto[] = [];
  res.forEach((p, k) => {
    if (!p) return;
    const from = watermarkSource(list[k], pageUrl);
    if (from) held.push({ u: p, from });
    else photos.push(p);
  });
  return { photos, held };
}

/** Inserta o actualiza una propiedad importada. Las nuevas quedan en borrador para revisarlas. */
export async function upsertDraft(bizId: number, d: Draft, source: string, opts: { autoPublish?: boolean } = {}) {
  const t = now();
  // Los textos entran sin links ni menciones a la fuente u otros portales.
  d = { ...d, title: cleanImportedText(d.title)?.slice(0, 90), description: cleanImportedText(d.description) };
  const prev = d.external_id
    ? (db().prepare('SELECT id, status, price, ext_photos, photos, photos_held FROM listings WHERE business_id = ? AND external_id = ?').get(bizId, d.external_id) as
        | { id: number; status: string; price: number; ext_photos: string | null; photos: string; photos_held: string }
        | undefined)
    : undefined;
  const extKey = JSON.stringify(d.photoUrls);
  let photos = prev ? parseJSON<string[]>(prev.photos, []) : [];
  let held = prev ? parseJSON<HeldPhoto[]>(prev.photos_held, []) : [];
  if (!prev || (prev.ext_photos !== extKey && d.photoUrls.length)) ({ photos, held } = await downloadPhotos(bizId, d.photoUrls, d.sourceUrl));
  const vals = [d.op, d.tipo, d.zona || 'ciudad', d.title ?? null, d.barrio ?? null, d.calle ?? null, d.price, d.op === 'venta' ? 'USD' : 'ARS', d.exp, d.m2, d.m2t || d.m2,
    d.amb, d.dorms, d.baths, d.cochera, d.antig, d.orient || null, d.description ?? null, JSON.stringify(d.feats), JSON.stringify(photos), JSON.stringify(d.media), extKey, JSON.stringify(held)];
  if (prev) {
    db().prepare(
      `UPDATE listings SET op=?, tipo=?, zona=?, title=?, barrio=?, calle=?, price=?, currency=?, exp=?, m2=?, m2t=?, amb=?, dorms=?, baths=?, cochera=?, antig=?, orient=COALESCE(?, orient),
       description=?, feats=?, photos=?, media=?, ext_photos=?, photos_held=?, prev_price = CASE WHEN ? < price THEN price ELSE prev_price END,
       status = CASE WHEN status = 'pausada' AND source = ? AND photos != '[]' THEN 'activa' ELSE status END, updated_at=? WHERE id=?`,
    ).run(...vals, d.price, source, t, prev.id);
    return { id: prev.id, created: false, priceChanged: prev.price !== d.price };
  }
  const status = opts.autoPublish && d.price && photos.length && d.zona ? 'activa' : 'borrador';
  const id = Number(db().prepare(
    `INSERT INTO listings (op, tipo, zona, title, barrio, calle, price, currency, exp, m2, m2t, amb, dorms, baths, cochera, antig, orient, description, feats, photos, media, ext_photos, photos_held,
     business_id, status, source, external_id, created_at, updated_at, published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(...vals, bizId, status, source, d.external_id ?? null, t, t, status === 'activa' ? t : null).lastInsertRowid);
  if (d.attrs && Object.keys(d.attrs).length) db().prepare('UPDATE listings SET attrs = ? WHERE id = ?').run(JSON.stringify(d.attrs), id);
  return { id, created: true, priceChanged: false };
}

/** Sincroniza el feed (XML o CSV) configurado por un negocio. Lo usa el botón y la tarea diaria. */
export async function syncFeed(bizId: number) {
  const b = db().prepare('SELECT settings, verified, import_off FROM businesses WHERE id = ?').get(bizId) as { settings: string; verified: number; import_off: number } | undefined;
  const s = parseJSON<{ feedUrl?: string }>(b?.settings, {});
  if (!b || !s.feedUrl) return 'Sin feed configurado';
  if (b.import_off) return 'Importador apagado por el super admin';
  const r = await safeFetch(s.feedUrl, { maxBytes: 30e6, timeoutMs: 60000 });
  if (!r) {
    logImport(bizId, 'Feed', 'No se pudo leer el feed. Revisá la dirección.');
    return 'No se pudo leer el feed';
  }
  const text = r.body.toString('utf8');
  const items = /^\s*</.test(text) ? parseXML(text).map((x) => fromRecord(x.rec, x.images)) : parseCSV(text).map((x) => fromRecord(x));
  const valid = items.filter((d) => d.external_id).slice(0, 1000);
  let created = 0, changed = 0;
  for (const d of valid) {
    const res = await upsertDraft(bizId, d, 'feed', { autoPublish: !!b.verified });
    if (res.created) created++;
    else if (res.priceChanged) changed++;
  }
  // Lo que ya no está en el feed se pausa (se vendió o se dio de baja en el sistema).
  const ids = new Set(valid.map((d) => d.external_id));
  const gone = (db().prepare("SELECT id, external_id FROM listings WHERE business_id = ? AND source = 'feed' AND status = 'activa'").all(bizId) as { id: number; external_id: string }[])
    .filter((x) => !ids.has(x.external_id));
  for (const g of gone) db().prepare("UPDATE listings SET status = 'pausada', updated_at = ? WHERE id = ?").run(now(), g.id);
  const msg = `${valid.length} propiedades leídas, ${created} nuevas, ${changed} con cambio de precio${gone.length ? `, ${gone.length} pausadas porque ya no están` : ''}`;
  logImport(bizId, 'Feed', msg);
  return msg;
}
