'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { db, getSetting, now, tx } from '../db';
import { requireAdmin, requireBusiness, type Business, type User } from '../auth';
import { freeCap, launch } from '../launch';
import { FEATS, PUBLIC_OFFSET, parseJSON, type ListingRow } from '../listings';
import { deletePhotos } from '../photos';
import { geocodeListing, inArgentina } from '../geocode';
import { deleteListing } from '../listing-delete';
import { cocheraAutos, type CocheraTipo } from '@/lib/cochera';
import { checkWatches } from '../watches';
import { bumpListing } from '../bumps';
import { logFeatured } from '../featured';
import { DEFAULT_PLANS, type Plan } from '@/lib/plans';
import { DOLAR, ZONES } from '@/lib/data';
import { geoShows } from '@/lib/geo-state';
import { geoNow } from '../geo-state';
import type { MediaLink } from '@/lib/types';
import { attrsFor, isTipo, type Attrs } from '@/lib/tipos';
import type { FormState } from './auth';
import { opFrom, parseBusy, busyToStr } from '@/lib/temporario';
import { syncListingIcal } from '../ical';
import { cleanPhotoMeta, coversFirst } from '@/lib/gallery';
import { normOrient } from '@/lib/orient';

const num = (v: FormDataEntryValue | null, max = 1e12) => {
  const n = Number(String(v ?? '').replace(/\./g, '').replace(',', '.').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const txt = (v: FormDataEntryValue | null, max: number) => String(v ?? '').trim().slice(0, max) || null;

export async function plansNow(): Promise<Plan[]> {
  return getSetting<Plan[]>('plans', DEFAULT_PLANS);
}

function limits(biz: { plan: string; verified: number; kind?: string }) {
  const plan = getSetting<Plan[]>('plans', DEFAULT_PLANS).find((p) => p.id === biz.plan) ?? DEFAULT_PLANS[0];
  const unverifiedCap = getSetting<number>('unverified_cap', 5);
  // Plan gratis de lanzamiento: las inmobiliarias sin plan pueden tener algunos avisos publicados sin pagar.
  const cap = plan.limit == null ? Infinity : Math.max(plan.limit, plan.price ? 0 : freeCap(biz.kind ?? ''));
  return { plan, cap: biz.verified ? cap : Math.min(cap, unverifiedCap) };
}

const liveCount = (bizId: number, except = 0) =>
  (db().prepare("SELECT COUNT(*) n FROM listings WHERE business_id = ? AND status IN ('activa','revision','reservada') AND id != ? AND (paid_until IS NULL OR paid_until < ?)").get(bizId, except, Date.now()) as { n: number }).n;

function cleanMedia(raw: string): MediaLink[] {
  return parseJSON<MediaLink[]>(raw, [])
    .filter((m) => m && typeof m.url === 'string' && /^https:\/\/[^\s]+$/.test(m.url))
    .slice(0, 12)
    .map((m) => ({ url: m.url.slice(0, 400), title: typeof m.title === 'string' ? m.title.slice(0, 80) : undefined }));
}

export async function saveListing(_: FormState, fd: FormData): Promise<FormState> {
  const { user, biz, impersonating } = await requireBusiness();
  const id = Number(fd.get('id')) || 0;
  const prev = id ? (db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as ListingRow | undefined) : undefined;
  if (id && !prev) return { error: 'No encontramos esa propiedad.' };
  // Si el super admin entró "como" el negocio, el cambio queda registrado a su nombre.
  return writeListing(fd, { biz, prev, editor: impersonating ? user : null });
}

/**
 * El super admin edita cualquier propiedad del sitio (de una inmobiliaria, de un dueño directo o importada) desde
 * su propio panel, con el mismo formulario. No le aplican los topes del plan del negocio y puede cambiarle el estado.
 */
export async function adminSaveListing(_: FormState, fd: FormData): Promise<FormState> {
  const user = await requireAdmin();
  const prev = db().prepare('SELECT * FROM listings WHERE id = ?').get(Number(fd.get('id')) || 0) as ListingRow | undefined;
  if (!prev) return { error: 'No encontramos esa propiedad.' };
  const biz = db().prepare('SELECT * FROM businesses WHERE id = ?').get(prev.business_id) as Business | undefined;
  if (!biz) return { error: 'No encontramos el negocio de esa propiedad.' };
  return writeListing(fd, { biz, prev, editor: user, admin: true });
}

async function writeListing(fd: FormData, ctx: { biz: Business; prev?: ListingRow; editor: User | null; admin?: boolean }): Promise<FormState> {
  const { biz, prev, admin } = ctx;
  const id = prev?.id ?? 0;
  const intent = String(fd.get('intent') || 'draft');

  const op = opFrom(fd.get('op'));
  const rawTipo = fd.get('tipo');
  const tipo = isTipo(rawTipo) ? rawTipo : 'Casa';
  const attrs: Attrs = {};
  for (const d of attrsFor(tipo)) {
    const raw = fd.get('a_' + d.k);
    if (d.type === 'bool') { if (raw === 'on') attrs[d.k] = true; continue; }
    if (raw == null || String(raw).trim() === '') continue;
    if (d.type === 'num') { const n = Number(String(raw).replace(',', '.')); if (Number.isFinite(n) && n > 0) attrs[d.k] = Math.min(n, 1e12); }
    else if (d.type === 'select') { if (d.options?.includes(String(raw))) attrs[d.k] = String(raw); }
    else attrs[d.k] = String(raw).trim().slice(0, 120);
  }
  {
    // "Ideal para X a Y personas" corregido por el negocio (vacío = automático).
    const c = (k: string) => Math.min(40, Math.max(0, Math.round(Number(String(fd.get(k) || '').replace(/[^\d]/g, ''))) || 0));
    const cmin = c('cap_min'), cmax = c('cap_max');
    if (cmax) { attrs.cap_max = cmax; if (cmin) attrs.cap_min = Math.min(cmin, cmax); }
  }
  // Cochera: tipo elegido (sin / cochera / doble / pasante). Tipos sin ese campo usan el número de siempre.
  const cochT = fd.get('cochera_tipo');
  let cocheraN: number | null = null;
  if (cochT != null) {
    const t = String(cochT) as CocheraTipo;
    cocheraN = cocheraAutos(t);
    if (cocheraN) attrs.coch = t;
  }
  // Ubicación marcada a mano en el mapa (opcional): gana sobre la que se busca por la calle.
  const pinLat = Number(fd.get('lat')), pinLon = Number(fd.get('lon'));
  const pin = String(fd.get('lat') || '') !== '' && inArgentina(pinLat, pinLon) ? { lat: +pinLat.toFixed(6), lon: +pinLon.toFixed(6) } : null;
  if (pin) attrs.pin = true;
  if (op === 'temporario') {
    const prevA = prev ? parseJSON<Attrs>(prev.attrs, {}) : {};
    const n = (k: string, max: number) => { const x = Math.round(Number(String(fd.get(k) || '').replace(/[^\d]/g, ''))); return x > 0 ? Math.min(x, max) : 0; };
    if (n('t_limp', 1e9)) attrs.t_limp = n('t_limp', 1e9);
    if (n('t_min', 60)) attrs.t_min = n('t_min', 60);
    if (n('t_hues', 50)) attrs.t_hues = n('t_hues', 50);
    const ical = String(fd.get('t_ical') || '').trim();
    if (/^https:\/\/[^\s]{8,600}$/.test(ical)) attrs.t_ical = ical;
    const link = String(fd.get('t_link') || '').trim();
    if (/^https:\/\/[^\s]{8,600}$/.test(link)) attrs.t_link = link;
    const manual = busyToStr(parseBusy(String(fd.get('t_manual') || '')));
    if (manual) attrs.t_manual = manual;
    // Lo que trajo el calendario sincronizado se mantiene hasta la próxima sincronización.
    if (attrs.t_ical && attrs.t_ical === prevA.t_ical) { if (prevA.t_busy) attrs.t_busy = prevA.t_busy; if (prevA.t_sync) attrs.t_sync = prevA.t_sync; }
  }
  const zona = ZONES.some((z) => z.id === fd.get('zona')) ? String(fd.get('zona')) : '';
  if (!zona) return { error: 'Elegí la zona.' };
  {
    // Zonas y barrios apagados (o en Próximamente) no reciben avisos nuevos; si ya estaba ahí, se puede seguir editando.
    const gv = geoNow();
    const b = txt(fd.get('barrio'), 60) ?? '';
    const same = prev && prev.zona === zona && (prev.barrio ?? '') === b;
    if (!same && !geoShows(gv, { zona, barrio: b || undefined })) return { error: 'Esa zona o barrio todavía no está abierto en inmoya. Elegí otro o escribinos.' };
  }
  let price = num(fd.get('price'));
  const cur = fd.get('currency') === 'ARS' ? 'ARS' : 'USD';
  // El sitio muestra venta en dólares y alquiler en pesos: si lo cargaron en la otra moneda, lo pasamos al dólar de referencia.
  const native = op === 'venta' ? 'USD' : 'ARS';
  if (cur !== native) price = native === 'USD' ? Math.round(price / DOLAR) : Math.round(price * DOLAR);
  const photos0 = parseJSON<string[]>(String(fd.get('photos') || '[]'), []).filter((u) => /^\/media\/\d+\/[\w-]+$/.test(u)).slice(0, 30);
  // Portada (y más adelante espacio) de cada foto. Las portadas van primero: la primera es la de tarjetas y redes.
  const photoMeta = cleanPhotoMeta(parseJSON<unknown>(String(fd.get('photo_meta') || '{}'), {}), photos0);
  const photos = coversFirst(photos0, (u) => !!photoMeta[u]?.cover);
  const media = cleanMedia(String(fd.get('media') || '[]'));
  const ig = txt(fd.get('instagram'), 300);
  const feats = Object.fromEntries(FEATS.map(([k]) => [k, fd.get('f_' + k) === 'on']));
  const v = {
    op, tipo, zona, title: txt(fd.get('title'), 90), barrio: txt(fd.get('barrio'), 60), calle: txt(fd.get('calle'), 90), price, currency: native,
    exp: num(fd.get('exp')), m2: num(fd.get('m2'), 1e6), m2t: num(fd.get('m2t'), 1e7), amb: num(fd.get('amb'), 50), dorms: num(fd.get('dorms'), 50),
    baths: num(fd.get('baths'), 50), cochera: cocheraN ?? num(fd.get('cochera'), 50), antig: num(fd.get('antig'), 300), piso: num(fd.get('piso'), 200),
    calef: txt(fd.get('calef'), 40), orient: normOrient(fd.get('orient')) || null, description: txt(fd.get('description'), 5000),
    feats: JSON.stringify(feats), photos: JSON.stringify(photos), media: JSON.stringify(media),
    instagram: ig && /^https:\/\/(www\.)?instagram\.com\//.test(ig) ? ig : null,
    attrs: JSON.stringify(attrs),
  };
  if (intent === 'publish' && !admin) {
    if (!price) return { error: 'Poné el precio para publicar.' };
    if (!photos.length) return { error: 'Subí al menos una foto para publicar.' };
    const { cap, plan } = limits(biz);
    const wasLive = prev && ['activa', 'revision', 'reservada'].includes(prev.status);
    const paid = prev?.paid_until && prev.paid_until > Date.now();
    if (!wasLive && !paid && cap === 0)
      return { error: 'Guardala y publicala como aviso por 30 días desde "Pagos". Ahí elegís simple o destacado.' };
    if (!wasLive && !paid && liveCount(biz.id, id) >= cap)
      return { error: biz.verified || plan.limit != null && plan.limit <= cap ? `Llegaste al máximo de tu plan ${plan.name} (${cap}). Pausá alguna o pasate a Pro.` : `Sin verificar podés tener hasta ${cap} publicadas. Verificá tu negocio en "Mi negocio" para publicar más.` };
  }
  let status = prev?.status ?? 'borrador';
  if (intent === 'publish') status = prev?.status === 'activa' || prev?.status === 'reservada' ? prev.status : biz.verified ? 'activa' : 'revision';
  if (intent === 'draft' && (!prev || prev.status === 'borrador' || prev.status === 'rechazada')) status = 'borrador';
  if (admin) {
    // El super admin elige el estado a mano (o lo deja como estaba).
    const want = String(fd.get('status') || '');
    status = ADMIN_STATUSES.includes(want) || want === prev?.status ? want : prev?.status ?? 'borrador';
    if (status === 'activa' && !price) return { error: 'Poné el precio para dejarla publicada.' };
    if (status === 'activa' && !photos.length) return { error: 'Subí al menos una foto para dejarla publicada.' };
  }
  const t = now();
  const newId = tx(() => {
    const lid = write();
    db().prepare('UPDATE listings SET attrs = ?, photo_meta = ? WHERE id = ?').run(v.attrs, Object.keys(photoMeta).length ? JSON.stringify(photoMeta) : null, lid);
    return lid;
  });
  function write() {
    if (prev) {
      const removed = parseJSON<string[]>(prev.photos, []).filter((u) => !photos.includes(u));
      if (removed.length) void deletePhotos(removed);
      db().prepare(
        `UPDATE listings SET op=?, tipo=?, zona=?, title=?, barrio=?, calle=?, price=?, currency=?, exp=?, m2=?, m2t=?, amb=?, dorms=?, baths=?, cochera=?,
         antig=?, piso=?, calef=?, orient=?, description=?, feats=?, photos=?, media=?, instagram=?, status=?, updated_at=?,
         prev_price = CASE WHEN ? < price AND status = 'activa' THEN price ELSE prev_price END,
         published_at = CASE WHEN ? = 'activa' AND published_at IS NULL THEN ? ELSE published_at END,
         reject_reason = CASE WHEN ? THEN reject_reason ELSE NULL END WHERE id = ?`,
      ).run(v.op, v.tipo, v.zona, v.title, v.barrio, v.calle, v.price, v.currency, v.exp, v.m2, v.m2t, v.amb, v.dorms, v.baths, v.cochera, v.antig, v.piso,
        v.calef, v.orient, v.description, v.feats, v.photos, v.media, v.instagram, status, t, v.price, status, t, admin && status === 'rechazada' ? 1 : 0, prev.id);
      if (ctx.editor) logEdit(prev, { ...v, status }, ctx.editor, t);
      return prev.id;
    }
    return Number(db().prepare(
      `INSERT INTO listings (business_id, status, op, tipo, zona, title, barrio, calle, price, currency, exp, m2, m2t, amb, dorms, baths, cochera, antig, piso,
       calef, orient, description, feats, photos, media, instagram, source, created_at, updated_at, published_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(biz.id, status, v.op, v.tipo, v.zona, v.title, v.barrio, v.calle, v.price, v.currency, v.exp, v.m2, v.m2t, v.amb, v.dorms, v.baths, v.cochera, v.antig, v.piso,
      v.calef, v.orient, v.description, v.feats, v.photos, v.media, v.instagram, String(fd.get('source') || 'manual').slice(0, 30), t, t, status === 'activa' ? t : null).lastInsertRowid);
  }
  const hadPin = !!(prev && parseJSON<Attrs>(prev.attrs, {}).pin);
  if (pin) db().prepare('UPDATE listings SET lat = ?, lon = ? WHERE id = ?').run(pin.lat, pin.lon, newId);
  else if (!v.calle) { if (hadPin || prev?.calle) db().prepare('UPDATE listings SET lat = NULL, lon = NULL WHERE id = ?').run(newId); }
  else if (!prev || hadPin || prev.calle !== v.calle || prev.zona !== v.zona) void geocodeListing(newId);
  if (op === 'temporario' && attrs.t_ical && !attrs.t_busy) await syncListingIcal(newId).catch(() => null);
  if (prev) checkWatches(newId);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + newId}`);
  if (admin) {
    revalidatePath('/admin/publicado');
    redirect(`/admin/propiedades/${newId}?ok=1`);
  }
  redirect(`/panel?ok=${intent === 'publish' ? (status === 'activa' ? 'publicada' : 'revision') : 'guardada'}`);
}

const ADMIN_STATUSES = ['activa', 'revision', 'borrador', 'pausada', 'reservada', 'vendida', 'rechazada'];

/** Qué campos cambió el super admin, en palabras, para el historial de la propiedad. */
const EDIT_FIELDS: [keyof ListingRow, string][] = [
  ['op', 'operación'], ['tipo', 'tipo'], ['title', 'título'], ['zona', 'zona'], ['barrio', 'barrio'], ['calle', 'calle'], ['price', 'precio'],
  ['exp', 'expensas'], ['m2', 'm² cubiertos'], ['m2t', 'm² de terreno'], ['amb', 'ambientes'], ['dorms', 'dormitorios'], ['baths', 'baños'],
  ['cochera', 'cochera'], ['antig', 'antigüedad'], ['piso', 'piso'], ['calef', 'calefacción'], ['orient', 'orientación'], ['description', 'descripción'],
  ['feats', 'comodidades'], ['photos', 'fotos'], ['media', 'videos y links'], ['instagram', 'posteo de Instagram'], ['attrs', 'datos del tipo'], ['status', 'estado'],
];
function logEdit(prev: ListingRow, next: Record<string, unknown>, editor: User, ts: number) {
  // Vacío, null, {} y las comodidades en "no" cuentan igual, para no anotar cambios que no hubo.
  const norm = (x: unknown) => {
    if (x == null || x === '') return '';
    const str = String(x);
    if (!str.startsWith('{')) return str === '[]' ? '' : str;
    const o = parseJSON<Record<string, unknown>>(str, {});
    return JSON.stringify(Object.keys(o).sort().filter((k) => o[k] !== false && o[k] != null && o[k] !== '').map((k) => [k, o[k]]));
  };
  const changed = EDIT_FIELDS.filter(([k]) => k in next && norm(prev[k]) !== norm(next[k])).map(([, l]) => l);
  db().prepare('INSERT INTO listing_edits (listing_id, business_id, user_id, author, by_admin, fields, ts) VALUES (?,?,?,?,?,?,?)')
    .run(prev.id, prev.business_id, editor.id, editor.name?.trim() || editor.email, editor.role === 'admin' ? 1 : 0, JSON.stringify(changed), ts);
}

export async function setStatus(fd: FormData) {
  const { biz } = await requireBusiness();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as ListingRow | undefined;
  if (!l) return;
  if (to === 'borrar') {
    await deleteListing(l, 'negocio');
    revalidatePath('/panel');
    redirect('/panel?ok=borrada');
  } else if (['pausada', 'reservada', 'vendida'].includes(to) || (to === 'activa' && ['pausada', 'reservada'].includes(l.status))) {
    if (to === 'activa' && l.status === 'pausada' && (l as { paused_by?: string | null }).paused_by === 'impago') redirect('/panel?ok=impago');
    if (to === 'activa' && l.status === 'pausada' && !(l.paid_until && l.paid_until > Date.now()) && liveCount(biz.id, id) >= limits(biz).cap) redirect('/panel?ok=limite');
    db().prepare('UPDATE listings SET status = ?, paused_by = NULL, updated_at = ? WHERE id = ?').run(to, now(), id);
  }
  checkWatches(id);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  revalidatePath('/panel');
  // Se alquiló: le ofrecemos pasarla a inmoya Gestión (con el inquilino y el contrato ya armados).
  if (to === 'vendida' && l.op === 'alquiler') redirect(`/panel?ok=alquilada&l=${id}`);
}

/** Pausar o volver a publicar varias juntas (cada negocio, solo las suyas). */
export async function bulkStatus(fd: FormData) {
  const { biz } = await requireBusiness();
  const to = String(fd.get('to'));
  if (!['pausada', 'activa', 'borrar'].includes(to)) redirect('/panel');
  const ids = fd.getAll('ids').map(Number).filter(Boolean).slice(0, 500);
  if (to === 'borrar') {
    let b = 0;
    for (const id of ids) {
      const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as ListingRow | undefined;
      if (l) { await deleteListing(l, 'negocio'); b++; }
    }
    revalidatePath('/panel');
    redirect(`/panel?ok=borradas&n=${b}`);
  }
  let n = 0, tope = false;
  for (const id of ids) {
    const l = db().prepare('SELECT status, paid_until, paused_by FROM listings WHERE id = ? AND business_id = ?').get(id, biz.id) as { status: string; paid_until: number | null; paused_by: string | null } | undefined;
    if (!l) continue;
    if (to === 'pausada' && l.status !== 'activa' && l.status !== 'reservada') continue;
    if (to === 'activa' && l.status !== 'pausada') continue;
    if (to === 'activa' && l.paused_by === 'impago') { tope = true; continue; }
    if (to === 'activa' && !(l.paid_until && l.paid_until > Date.now()) && liveCount(biz.id, id) >= limits(biz).cap) { tope = true; continue; }
    db().prepare('UPDATE listings SET status = ?, updated_at = ? WHERE id = ?').run(to, now(), id);
    checkWatches(id);
    revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
    n++;
  }
  revalidatePath('/panel');
  redirect(tope ? '/panel?ok=limite' : `/panel?ok=${to === 'pausada' ? 'pausadas' : 'activadas'}&n=${n}`);
}

export async function featureListing(fd: FormData) {
  const { biz, impersonating } = await requireBusiness();
  if (!launch().biz_feature && !impersonating) redirect('/panel?ok=sin-destacados');
  const id = Number(fd.get('id'));
  const { plan } = limits(biz);
  const month = new Date().toISOString().slice(0, 7);
  const s = parseJSON<{ featMonth?: string; featUsed?: number }>(biz.settings, {});
  const used = s.featMonth === month ? s.featUsed ?? 0 : 0;
  if (used >= plan.featured) redirect('/panel?ok=sin-destacados');
  const until = now() + 7 * 864e5;
  const r = db().prepare("UPDATE listings SET featured_until = ? WHERE id = ? AND business_id = ? AND status = 'activa'").run(until, id, biz.id);
  if (r.changes) logFeatured(id, 'alta', 'plan', until);
  if (r.changes) db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...s, featMonth: month, featUsed: used + 1 }), biz.id);
  redirect('/panel?ok=destacada');
}

/** Refresh: sube la propiedad al principio de las más nuevas. Gasta uno del plan o, si no quedan, uno comprado. */
export async function bumpAction(fd: FormData) {
  const { biz } = await requireBusiness();
  const id = Number(fd.get('id'));
  const r = bumpListing(biz, id);
  if (r === 'ok') {
    revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
    revalidatePath('/', 'layout');
  }
  redirect(`/panel?ok=${r === 'ok' ? 'subida' : r}`);
}

export async function saveBusiness(_: FormState, fd: FormData): Promise<FormState> {
  const { biz } = await requireBusiness();
  const name = txt(fd.get('name'), 80);
  if (!name || name.length < 2) return { error: 'Poné el nombre del negocio.' };
  const ig = (txt(fd.get('instagram'), 60) || '').replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/.*$/, '');
  const web = txt(fd.get('website'), 200);
  const zones = fd.getAll('zones').map(String).filter((z) => ZONES.some((x) => x.id === z));
  const cuit = (txt(fd.get('cuit'), 20) || '').replace(/\D/g, '') || null;
  db().prepare('UPDATE businesses SET name=?, whatsapp=?, email=?, instagram=?, website=?, about=?, zones=?, cuit=?, matricula=? WHERE id=?').run(
    name, (txt(fd.get('whatsapp'), 20) || '').replace(/[^\d+]/g, '') || null, txt(fd.get('email'), 120), ig || null,
    web && /^https?:\/\//.test(web) ? web : null, txt(fd.get('about'), 1500), JSON.stringify(zones), cuit, txt(fd.get('matricula'), 40), biz.id,
  );
  const iva = [1, 4, 5, 6].includes(Number(fd.get('iva_cond'))) ? Number(fd.get('iva_cond')) : 5;
  const st = parseJSON<Record<string, unknown>>((db().prepare('SELECT settings FROM businesses WHERE id = ?').get(biz.id) as { settings: string }).settings, {});
  db().prepare('UPDATE businesses SET settings = ? WHERE id = ?').run(JSON.stringify({ ...st, iva_cond: iva }), biz.id);
  return { ok: cuit && !biz.verified ? 'Guardado. Con el CUIT cargado, el equipo de inmoya revisa tu verificación.' : 'Guardado.' };
}

export async function leadStatus(fd: FormData) {
  const { biz } = await requireBusiness();
  const to = String(fd.get('to'));
  if (!['nueva', 'respondida', 'archivada'].includes(to)) return;
  db().prepare('UPDATE leads SET status = ? WHERE id = ? AND business_id = ?').run(to, Number(fd.get('id')), biz.id);
  revalidatePath('/panel/consultas');
}

export async function stopImpersonating() {
  const { cookies } = await import('next/headers');
  (await cookies()).delete('iy_as');
  redirect('/admin/negocios');
}

/** Borrar desde la página de edición del aviso. */
export async function borrarPropiedad(fd: FormData) {
  const { biz } = await requireBusiness();
  const l = db().prepare('SELECT * FROM listings WHERE id = ? AND business_id = ?').get(Number(fd.get('id')), biz.id) as ListingRow | undefined;
  if (l) await deleteListing(l, 'negocio');
  revalidatePath('/panel');
  redirect('/panel?ok=borrada');
}

/** Super admin: borrar cualquier aviso desde su página. */
export async function adminBorrarPropiedad(fd: FormData) {
  await requireAdmin();
  const l = db().prepare('SELECT * FROM listings WHERE id = ?').get(Number(fd.get('id'))) as ListingRow | undefined;
  if (l) await deleteListing(l, 'admin');
  revalidatePath('/admin/publicado');
  redirect('/admin/publicado?ok=borradas&n=1');
}
