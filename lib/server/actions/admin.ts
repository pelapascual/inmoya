'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { db, getSetting, now, setSetting, slugify } from '../db';
import { requireAdmin } from '../auth';
import { PUBLIC_OFFSET } from '../listings';
import { prices } from '../billing';
import { logFeatured } from '../featured';
import { DEFAULT_PLANS, PLAN_IDS, planRefresh, type Plan } from '@/lib/plans';
import type { FormState } from './auth';
import { geoMap } from '../geo-state';
import { regionState, type GeoMap, type GeoState } from '@/lib/geo-state';

export async function moderate(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const ok = fd.get('ok') === '1';
  const reason = String(fd.get('reason') || '').trim().slice(0, 200) || 'No cumple las reglas de publicación.';
  if (ok) db().prepare("UPDATE listings SET status = 'activa', published_at = COALESCE(published_at, ?), reject_reason = NULL, updated_at = ? WHERE id = ?").run(now(), now(), id);
  else db().prepare("UPDATE listings SET status = 'rechazada', reject_reason = ?, updated_at = ? WHERE id = ?").run(reason, now(), id);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  revalidatePath('/admin/moderacion');
}

export async function updateBusiness(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const field = String(fd.get('field'));
  const value = String(fd.get('value'));
  if (field === 'plan' && (PLAN_IDS as string[]).includes(value)) db().prepare('UPDATE businesses SET plan = ? WHERE id = ?').run(value, id);
  if (field === 'verified') {
    db().prepare('UPDATE businesses SET verified = ? WHERE id = ?').run(value === '1' ? 1 : 0, id);
    // Al verificar, lo que estaba esperando revisión sale publicado.
    if (value === '1') db().prepare("UPDATE listings SET status = 'activa', published_at = COALESCE(published_at, ?) WHERE business_id = ? AND status = 'revision'").run(now(), id);
  }
  if (field === 'status' && ['activo', 'suspendido'].includes(value)) db().prepare('UPDATE businesses SET status = ? WHERE id = ?').run(value, id);
  // Importador por negocio: prendido (0) o apagado (1). Apagado también frena la sincronización diaria del feed.
  if (field === 'import') db().prepare('UPDATE businesses SET import_off = ? WHERE id = ?').run(value === 'off' ? 1 : 0, id);
  revalidatePath('/admin/negocios');
}

export async function viewAs(fd: FormData) {
  await requireAdmin();
  (await cookies()).set('iy_as', String(Number(fd.get('id'))), { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 3600 });
  const next = String(fd.get('next') || '');
  redirect(/^\/(panel|gestion)(\/[\w/-]*)?$/.test(next) ? next : '/panel');
}

/**
 * El super admin le da (o le saca) inmoya Gestión a un negocio, sin que tenga que contratarlo:
 * prueba gratis, cortesía (gratis por N meses o sin vencimiento), abono pago (se le cobra cada mes) o sin Gestión.
 */
export async function setGestion(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const mode = String(fd.get('mode'));
  const months = Math.max(0, Math.min(60, Number(fd.get('months')) || 0));
  const DAY = 864e5;
  const t = now();
  if (mode === 'prueba') db().prepare("UPDATE businesses SET gestion_status = 'prueba', gestion_until = ? WHERE id = ?").run(t + (prices().gestion_trial || 30) * DAY, id);
  if (mode === 'cortesia') db().prepare("UPDATE businesses SET gestion_status = 'cortesia', gestion_until = ? WHERE id = ?").run(months ? t + months * 30 * DAY : null, id);
  if (mode === 'activa') db().prepare("UPDATE businesses SET gestion_status = 'activa', gestion_until = MAX(COALESCE(gestion_until, 0), ?) WHERE id = ?").run(t + 30 * DAY, id);
  if (mode === 'no') db().prepare('UPDATE businesses SET gestion_status = NULL, gestion_until = NULL WHERE id = ?').run(id);
  revalidatePath('/admin/negocios');
  revalidatePath('/admin/gestion');
}

/**
 * Regalar meses de inmoya Gestión: se suman a lo que ya tiene (prueba, abono pago o regalo con fecha). Si no la tenía
 * o la había dado de baja, queda de regalo por esos meses. Con abono pago, esos meses no se le cobran (el cierre
 * mensual no genera la cuota mientras le queden más de 20 días).
 */
export async function giftGestionMonths(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const months = Math.max(1, Math.min(24, Number(fd.get('months')) || 1));
  const b = db().prepare('SELECT gestion_status, gestion_until, settings FROM businesses WHERE id = ?').get(id) as { gestion_status: string | null; gestion_until: number | null; settings: string } | undefined;
  if (!b) redirect('/admin/gestion');
  const DAY = 864e5;
  const t = now();
  if (b.gestion_status === 'cortesia' && !b.gestion_until) redirect('/admin/gestion?ok=ya-regalo');
  const keep = ['prueba', 'activa', 'cortesia'].includes(b.gestion_status ?? '') && (b.gestion_until ?? 0) > t;
  const until = (keep ? b.gestion_until! : t) + months * 30 * DAY;
  const status = keep ? b.gestion_status : 'cortesia';
  const st = JSON.parse(b.settings || '{}');
  st.ggift = { months: (st.ggift?.until > t ? st.ggift.months : 0) + months, until, at: t };
  db().prepare('UPDATE businesses SET gestion_status = ?, gestion_until = ?, settings = ? WHERE id = ?').run(status, until, JSON.stringify(st), id);
  revalidatePath('/admin/gestion');
  redirect(`/admin/gestion?ok=meses-${months}`);
}

/** Todo lo publicado: pausar, volver a activar o bajar una propiedad desde el super admin. */
export async function adminListing(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const to = String(fd.get('to'));
  const back = String(fd.get('back') || '/admin/publicado');
  if (['activa', 'pausada', 'rechazada'].includes(to)) {
    db().prepare(`UPDATE listings SET status = ?, reject_reason = ?, published_at = CASE WHEN ? = 'activa' THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?`)
      .run(to, to === 'rechazada' ? 'La bajó el equipo de inmoya.' : null, to, now(), now(), id);
  }
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  redirect(back.startsWith('/admin/publicado') ? back : '/admin/publicado');
}

export async function updateRegion(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const status = String(fd.get('status'));
  if (['activa', 'beta', 'pronto', 'pausada'].includes(status)) {
    db().prepare('UPDATE regions SET status = ? WHERE id = ?').run(status, id);
    // Las regiones también mandan en "Qué se ve en el sitio".
    const r = db().prepare("SELECT slug FROM regions WHERE id = ? AND level = 'region'").get(id) as { slug: string } | undefined;
    if (r) {
      const m = geoMap();
      m['r:' + r.slug] = status === 'activa' ? 'activa' : status === 'pausada' ? 'apagada' : 'pronto';
      setSetting('geo_status', m);
      revalidatePath('/', 'layout');
    }
  }
  const manager = fd.get('manager');
  if (manager != null) db().prepare('UPDATE regions SET manager = ? WHERE id = ?').run(String(manager).slice(0, 60) || null, id);
  revalidatePath('/admin/regiones');
}

export async function addRegion(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parent = Number(fd.get('parent')) || null;
  const name = String(fd.get('name') || '').trim().slice(0, 60);
  if (name.length < 2) return { error: 'Poné el nombre.' };
  const level = parent ? ((db().prepare('SELECT level FROM regions WHERE id = ?').get(parent) as { level: string } | undefined)?.level === 'country' ? 'province' : 'region') : 'country';
  const slug = level === 'country' ? String(fd.get('code') || '').toLowerCase().slice(0, 2) || slugify(name).slice(0, 2) : slugify(name);
  try {
    db().prepare('INSERT INTO regions (parent_id, level, slug, name, status, currency) VALUES (?,?,?,?,?,?)').run(parent, level, slug, name, 'pronto', String(fd.get('currency') || '') || null);
  } catch {
    return { error: 'Ya existe un lugar con ese nombre en ese nivel.' };
  }
  revalidatePath('/admin/regiones');
  return { ok: `${name} agregado como "pronto". Activalo cuando haya inmobiliarias.` };
}

export async function savePlans(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const plans = getSetting<Plan[]>('plans', DEFAULT_PLANS).map((p) => {
    const n = (k: string) => {
      const v = String(fd.get(`${p.id}_${k}`) ?? '').replace(/[^\d]/g, '');
      return v === '' ? null : Number(v);
    };
    return { ...p, price: n('price') ?? p.price, limit: fd.get(`${p.id}_limit`) === '' ? null : n('limit') ?? p.limit, featured: n('featured') ?? p.featured, refresh: n('refresh') ?? planRefresh(p) };
  });
  setSetting('plans', plans);
  setSetting('promo', String(fd.get('promo') || '').slice(0, 300));
  setSetting('unverified_cap', Math.max(0, Number(fd.get('unverified_cap')) || 5));
  return { ok: 'Planes guardados. Los cambios de precio rigen para altas y renovaciones nuevas.' };
}

const backTo = (fd: FormData, ok: string) => {
  const back = String(fd.get('back') || '/admin/publicado?ver=refresh');
  const u = new URL(/^\/admin\/publicado(\?[\w=&%.+-]*)?$/.test(back) ? back : '/admin/publicado?ver=refresh', 'http://x');
  u.searchParams.set('ok', ok);
  revalidatePath('/admin/publicado');
  redirect(u.pathname + u.search);
};

/** Refresh hecho por el equipo de inmoya: sube la propiedad sin gastar los del negocio. */
export async function adminBump(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const l = db().prepare('SELECT business_id, status FROM listings WHERE id = ?').get(id) as { business_id: number; status: string } | undefined;
  if (!l || !['activa', 'reservada'].includes(l.status)) return backTo(fd, 'no-activa');
  const t = now();
  db().prepare('UPDATE listings SET bumped_at = ? WHERE id = ?').run(t, id);
  db().prepare("INSERT INTO bumps (business_id, listing_id, source, ts) VALUES (?,?,'admin',?)").run(l.business_id, id, t);
  revalidatePath('/', 'layout');
  backTo(fd, 'subida');
}

/** Regala refresh a un negocio (se suman a los comprados, no vencen). */
export async function giftBumps(fd: FormData) {
  await requireAdmin();
  const n = Math.max(1, Math.min(100, Number(fd.get('n')) || 5));
  db().prepare('UPDATE businesses SET bump_credits = bump_credits + ? WHERE id = ?').run(n, Number(fd.get('biz')));
  backTo(fd, 'regalados');
}

/** Suma 30 días a un aviso pago (renovación sin cargo desde el super admin). */
export async function extendPaid(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('id'));
  const t = now();
  const l = db().prepare('SELECT paid_until, status FROM listings WHERE id = ?').get(id) as { paid_until: number | null; status: string } | undefined;
  if (!l) return backTo(fd, 'no-activa');
  const until = Math.max(t, l.paid_until ?? 0) + 30 * 864e5;
  db().prepare(`UPDATE listings SET paid_until = ?, status = CASE WHEN status = 'vencida' THEN 'activa' ELSE status END, updated_at = ? WHERE id = ?`).run(until, t, id);
  revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
  backTo(fd, 'renovado');
}

/** Pausar o reactivar en lote desde Todo lo publicado: propiedades, negocios o banners. */
export async function adminBulk(fd: FormData) {
  await requireAdmin();
  const que = String(fd.get('que'));
  const to = String(fd.get('to'));
  const ids = fd.getAll('ids').map(Number).filter(Boolean).slice(0, 1000);
  const t = now();
  let n = 0;
  for (const id of ids) {
    if (que === 'props' && ['activa', 'pausada', 'rechazada'].includes(to)) {
      n += Number(db().prepare(`UPDATE listings SET status = ?, reject_reason = ?, published_at = CASE WHEN ? = 'activa' THEN COALESCE(published_at, ?) ELSE published_at END, updated_at = ? WHERE id = ?`)
        .run(to, to === 'rechazada' ? 'La bajó el equipo de inmoya.' : null, to, t, t, id).changes);
      revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
    } else if (que === 'props' && to === 'mover') {
      // Pasar la propiedad a otro negocio (si ese negocio ya tiene la misma importada, se saltea).
      const dest = Number(fd.get('biz_to'));
      if (!dest || !db().prepare('SELECT 1 FROM businesses WHERE id = ?').get(dest)) break;
      try { n += Number(db().prepare('UPDATE listings SET business_id = ?, updated_at = ? WHERE id = ?').run(dest, t, id).changes); } catch {}
      revalidatePath(`/propiedad/${PUBLIC_OFFSET + id}`);
    } else if (que === 'props' && to === 'destacar') {
      const l = db().prepare("SELECT featured_until FROM listings WHERE id = ? AND status IN ('activa','reservada')").get(id) as { featured_until: number | null } | undefined;
      if (!l) continue;
      const until = Math.max(t, l.featured_until ?? 0) + 30 * 864e5;
      db().prepare('UPDATE listings SET featured_until = ? WHERE id = ?').run(until, id);
      logFeatured(id, (l.featured_until ?? 0) > t ? 'extension' : 'alta', 'admin', until);
      n++;
    } else if (que === 'negocios' && ['activo', 'suspendido'].includes(to)) {
      n += Number(db().prepare('UPDATE businesses SET status = ? WHERE id = ?').run(to, id).changes);
    } else if (que === 'banners' && ['activo', 'pausado'].includes(to)) {
      n += Number(db().prepare('UPDATE banners SET status = ? WHERE id = ?').run(to, id).changes);
    }
  }
  revalidatePath('/', 'layout');
  const back = String(fd.get('back') || '/admin/publicado');
  const u = new URL(/^\/admin\/publicado(\?[\w=&%.+-]*)?$/.test(back) ? back : '/admin/publicado', 'http://x');
  u.searchParams.set('ok', 'lote'); u.searchParams.set('n', String(n));
  redirect(u.pathname + u.search);
}

/** Prender, apagar o poner "Próximamente" regiones, zonas y barrios. */
export async function saveGeo(fd: FormData) {
  await requireAdmin();
  const m: GeoMap = {};
  const ok = ['activa', 'pronto', 'apagada'];
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith('g_') || typeof v !== 'string' || !ok.includes(v)) continue;
    const key = k.slice(2);
    if (/^(r|z):[\w-]+$/.test(key) || /^b:[\w-]+\|.{1,80}$/.test(key)) m[key] = v as GeoState;
  }
  // Solo guardamos lo que cambia respecto de lo de fábrica, así lo nuevo arranca como corresponde.
  const clean: GeoMap = {};
  for (const [k, v] of Object.entries(m)) {
    const def = k.startsWith('r:') ? regionState({}, k.slice(2)) : 'activa';
    if (v !== def) clean[k] = v;
  }
  setSetting('geo_status', clean);
  for (const [k, v] of Object.entries(m)) {
    if (!k.startsWith('r:')) continue;
    db().prepare("UPDATE regions SET status = ? WHERE level = 'region' AND slug = ?").run(v === 'activa' ? 'activa' : v === 'apagada' ? 'pausada' : 'pronto', k.slice(2));
  }
  revalidatePath('/', 'layout');
  redirect('/admin/regiones?ok=geo');
}

/** El super admin importa avisos (link, texto o planilla) y los asigna al negocio que elija. */
export async function adminImport(fd: FormData) {
  await requireAdmin();
  const bizId = Number(fd.get('biz'));
  const how = String(fd.get('how'));
  const publish = fd.get('publish') === 'on';
  const fail = (m: string) => redirect(`/admin/publicado?ver=importar&err=${encodeURIComponent(m)}&biz=${bizId || ''}`);
  if (!bizId || !db().prepare('SELECT 1 FROM businesses WHERE id = ?').get(bizId)) fail('Elegí a qué negocio van.');
  const { fromPage, fromRecord, fromText, parseCSV } = await import('../importers');
  const { upsertDraft, logImport } = await import('../importSync');
  const { safeFetch } = await import('../fetch');
  const drafts: Awaited<ReturnType<typeof fromText>>[] = [];
  let src = 'admin';
  if (how === 'link') {
    const urls = String(fd.get('urls') || '').split(/\s+/).filter((u) => /^https?:\/\/\S+$/.test(u)).slice(0, 30);
    if (!urls.length) fail('Pegá uno o más links completos (empiezan con https://), uno por línea.');
    for (const u of urls) {
      const r = await safeFetch(u, { maxBytes: 6e6 });
      if (r) drafts.push(fromPage(r.body.toString('utf8'), r.url));
    }
    if (!drafts.length) fail('No pudimos abrir esos links. Algunos portales bloquean la lectura: probá con "Texto".');
    src = 'link';
  } else if (how === 'texto') {
    const text = String(fd.get('text') || '').trim();
    if (text.length < 20) fail('Pegá el texto completo del aviso.');
    drafts.push(fromText(text.slice(0, 5000)));
    src = 'texto';
  } else {
    const f = fd.get('file');
    let text = String(fd.get('csv') || '');
    if (f instanceof File && f.size) text = await f.text();
    const rows = parseCSV(text).slice(0, 500);
    if (!rows.length) fail('Subí la planilla (CSV) con los nombres de las columnas en la primera fila.');
    for (const r of rows) { const d = fromRecord(r); if (d.price || d.title || d.description) drafts.push(d); }
    src = 'planilla';
  }
  let n = 0, pub = 0;
  for (const d of drafts) {
    const res = await upsertDraft(bizId, d, src);
    n++;
    if (publish && res.created) {
      const ok = db().prepare("UPDATE listings SET status = 'activa', published_at = COALESCE(published_at, ?), updated_at = ? WHERE id = ? AND status = 'borrador' AND price > 0 AND photos != '[]'").run(now(), now(), res.id).changes;
      pub += Number(ok);
    }
  }
  logImport(bizId, 'Super admin', `${n} cargadas por el equipo de inmoya${pub ? `, ${pub} publicadas` : ''}`);
  revalidatePath('/', 'layout');
  redirect(`/admin/publicado?ver=propiedades&biz=${bizId}&ok=importadas&n=${n}&pub=${pub}`);
}
