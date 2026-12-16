import 'server-only';
import crypto from 'node:crypto';
import { getSetting, setSetting } from './db';
import { SITE_URL } from '@/lib/seo';
import { demo } from './google-demo';

const DEMO = process.env.GOOGLE_DEMO === '1';

// Conexión con Google Search Console y Google Analytics 4 (como Site Kit, pero dentro de inmoya).
// Usa una "cuenta de servicio" de Google: un usuario robot que Pela invita como lector en
// Search Console y en Analytics. No hace falta pantalla de permisos ni que se venza la sesión.
// Todo se pide desde el servidor y se guarda un rato en memoria para que el panel abra rápido.

export type ServiceAccount = { client_email: string; private_key: string; project_id?: string };
export type GoogleCfg = { sa?: ServiceAccount; gscSite?: string; gaProperty?: string; gaMeasurement?: string };

const SCOPES = [
  'https://www.googleapis.com/auth/webmasters', // Search Console (lectura + enviar sitemap)
  'https://www.googleapis.com/auth/analytics.readonly', // Analytics (solo lectura)
].join(' ');

export const googleCfg = (): GoogleCfg => getSetting<GoogleCfg>('google', {});
export const saveGoogleCfg = (c: GoogleCfg) => {
  setSetting('google', c);
  cache.clear();
  tok = null;
};

/** Lee el archivo .json que da Google al crear la clave. Devuelve null si no sirve. */
export function parseServiceAccount(raw: string): ServiceAccount | null {
  try {
    const j = JSON.parse(raw.trim());
    if (j?.type !== 'service_account' || !j.client_email || !String(j.private_key || '').includes('PRIVATE KEY')) return null;
    return { client_email: String(j.client_email), private_key: String(j.private_key), project_id: j.project_id ? String(j.project_id) : undefined };
  } catch {
    return null;
  }
}

// ——— Token de acceso (JWT firmado con la clave privada, sin librerías) ———
let tok: { t: string; exp: number; who: string } | null = null;
const b64 = (o: unknown) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

async function token(): Promise<string> {
  const sa = googleCfg().sa;
  if (!sa) throw new GError('Falta conectar la cuenta de Google.', 'nocfg');
  if (tok && tok.who === sa.client_email && tok.exp > Date.now() + 60_000) return tok.t;
  const now = Math.floor(Date.now() / 1000);
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({ iss: sa.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + sig }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!r.ok || !j.access_token) throw new GError('Google no aceptó la clave: ' + (j.error_description || r.status) + '. Volvé a subir el archivo .json.', 'auth');
  tok = { t: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000, who: sa.client_email };
  return tok.t;
}

export class GError extends Error {
  constructor(msg: string, public code: 'nocfg' | 'auth' | 'perm' | 'api' | 'off' = 'api') {
    super(msg);
  }
}

async function gfetch<T>(url: string, body?: unknown, method = body ? 'POST' : 'GET'): Promise<T> {
  if (DEMO) return demo(url, body as Record<string, unknown>) as T;
  const r = await fetch(url, {
    method,
    headers: { authorization: 'Bearer ' + (await token()), ...(body ? { 'content-type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  if (r.ok) return (r.status === 204 ? {} : await r.json().catch(() => ({}))) as T;
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string; status?: string } };
  const m = j.error?.message || String(r.status);
  if (/has not been used|is disabled|SERVICE_DISABLED/i.test(m)) {
    const api = /analyticsdata/.test(url) ? 'Google Analytics Data API' : /analyticsadmin/.test(url) ? 'Google Analytics Admin API' : 'Google Search Console API';
    throw new GError(`Falta habilitar "${api}" en Google Cloud (paso 2 de la guía).`, 'off');
  }
  if (r.status === 403 || r.status === 401) throw new GError('La cuenta robot no tiene permiso todavía. Revisá que la hayas invitado (pasos 5 y 6).', 'perm');
  throw new GError('Google respondió: ' + m);
}

// ——— Memoria corta para que el panel no espere a Google en cada visita ———
const g = globalThis as unknown as { __gcache?: Map<string, { exp: number; v: unknown }> };
const cache = (g.__gcache ??= new Map());
async function cached<T>(key: string, mins: number, fn: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.v as T;
  const v = await fn();
  cache.set(key, { exp: Date.now() + mins * 60_000, v });
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return v;
}

/** Devuelve [dato, error] para que una parte que falla no rompa el resto de la página. */
export async function safe<T>(p: Promise<T>): Promise<[T | null, string | null]> {
  try {
    return [await p, null];
  } catch (e) {
    return [null, e instanceof Error ? e.message : String(e)];
  }
}

// ——— Fechas (Search Console tarda ~2 días en tener los datos) ———
const ymd = (d: Date) => d.toISOString().slice(0, 10);
export function ranges(days: number, lagDays = 2) {
  const end = new Date(Date.now() - lagDays * 864e5);
  const start = new Date(end.getTime() - (days - 1) * 864e5);
  const pEnd = new Date(start.getTime() - 864e5);
  const pStart = new Date(pEnd.getTime() - (days - 1) * 864e5);
  return { start: ymd(start), end: ymd(end), pStart: ymd(pStart), pEnd: ymd(pEnd) };
}

// ═════════════ Search Console ═════════════
const host = new URL(SITE_URL).hostname.replace(/^www\./, '');

/** Busca solo qué propiedad de Search Console es inmoya (dominio o prefijo de URL). */
export async function gscSite(): Promise<string> {
  const c = googleCfg();
  if (c.gscSite) return c.gscSite;
  const j = await cached('gsc:sites', 30, () => gfetch<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>('https://www.googleapis.com/webmasters/v3/sites'));
  const list = (j.siteEntry || []).filter((s) => s.permissionLevel !== 'siteUnverifiedUser' && s.siteUrl.includes(host));
  const pick = list.find((s) => s.siteUrl === 'sc-domain:' + host) || list.find((s) => s.siteUrl.startsWith('https://')) || list[0];
  if (!pick) throw new GError(`La cuenta robot todavía no ve ${host} en Search Console. Invitala en Configuración → Usuarios y permisos (paso 5).`, 'perm');
  saveGoogleCfg({ ...c, gscSite: pick.siteUrl });
  return pick.siteUrl;
}

export type GscRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };
type GscQ = { start: string; end: string; dims?: ('query' | 'page' | 'date' | 'device' | 'country')[]; limit?: number; pageRegex?: string; order?: 'clicks' | 'impressions' };

export async function gscQuery(q: GscQ): Promise<GscRow[]> {
  const site = await gscSite();
  const body: Record<string, unknown> = { startDate: q.start, endDate: q.end, dimensions: q.dims || [], rowLimit: q.limit ?? 25, dataState: 'all' };
  if (q.pageRegex) body.dimensionFilterGroups = [{ filters: [{ dimension: 'page', operator: 'includingRegex', expression: q.pageRegex }] }];
  return cached('gsc:' + JSON.stringify(body), 60, async () => {
    const j = await gfetch<{ rows?: GscRow[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, body);
    return j.rows || [];
  });
}

export type GscTotals = { clicks: number; impressions: number; ctr: number; position: number };
export async function gscTotals(start: string, end: string, pageRegex?: string): Promise<GscTotals> {
  const r = (await gscQuery({ start, end, pageRegex, limit: 1 }))[0];
  return r ? { clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position } : { clicks: 0, impressions: 0, ctr: 0, position: 0 };
}

export type Sitemap = { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string; warnings?: string; contents?: { type: string; submitted?: string; indexed?: string }[] };
export async function gscSitemaps(): Promise<Sitemap[]> {
  const site = await gscSite();
  return cached('gsc:sitemaps', 30, async () => (await gfetch<{ sitemap?: Sitemap[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps`)).sitemap || []);
}

export async function gscSubmitSitemap(): Promise<void> {
  const site = await gscSite();
  await gfetch(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/sitemaps/${encodeURIComponent(SITE_URL + '/sitemap.xml')}`, undefined, 'PUT');
  cache.delete('gsc:sitemaps');
}

export type Inspection = { url: string; verdict: string; coverage: string; lastCrawl?: string; mobile?: string; canonical?: string; at: number };
/** Pregunta a Google si una página está en el índice. Google permite ~2.000 por día; guardamos el resultado 24 h. */
export async function gscInspect(url: string): Promise<Inspection> {
  const site = await gscSite();
  const saved = getSetting<Record<string, Inspection>>('google_inspect', {});
  const prev = saved[url];
  if (prev && prev.at > Date.now() - 864e5) return prev;
  const j = await gfetch<{ inspectionResult?: { indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string; googleCanonical?: string }; mobileUsabilityResult?: { verdict?: string } } }>(
    'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
    { inspectionUrl: url, siteUrl: site, languageCode: 'es-419' },
  );
  const s = j.inspectionResult?.indexStatusResult || {};
  const out: Inspection = { url, verdict: s.verdict || 'VERDICT_UNSPECIFIED', coverage: s.coverageState || '', lastCrawl: s.lastCrawlTime, canonical: s.googleCanonical, mobile: j.inspectionResult?.mobileUsabilityResult?.verdict, at: Date.now() };
  const next = { ...getSetting<Record<string, Inspection>>('google_inspect', {}), [url]: out };
  const keys = Object.keys(next);
  if (keys.length > 400) for (const k of keys.sort((a, b) => next[a].at - next[b].at).slice(0, keys.length - 400)) delete next[k];
  setSetting('google_inspect', next);
  return out;
}
export const savedInspections = () => getSetting<Record<string, Inspection>>('google_inspect', {});

// ═════════════ Google Analytics 4 ═════════════
export async function gaProperty(): Promise<string> {
  const c = googleCfg();
  if (c.gaProperty) return c.gaProperty;
  const j = await cached('ga:acc', 30, () =>
    gfetch<{ accountSummaries?: { propertySummaries?: { property: string; displayName: string }[] }[] }>('https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200'),
  );
  const props = (j.accountSummaries || []).flatMap((a) => a.propertySummaries || []);
  const pick = props.find((p) => /inmoya/i.test(p.displayName)) || props[0];
  if (!pick) throw new GError('La cuenta robot todavía no ve ninguna propiedad de Analytics. Invitala como Lector (paso 6).', 'perm');
  const id = pick.property.replace('properties/', '');
  saveGoogleCfg({ ...c, gaProperty: id });
  return id;
}

type GaReport = { rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[] };
export type GaRow = { d: string[]; m: number[] };
export async function gaReport(o: { start: string; end: string; dims?: string[]; metrics: string[]; limit?: number; orderBy?: string; eventIn?: string[] }): Promise<GaRow[]> {
  const prop = await gaProperty();
  const body: Record<string, unknown> = {
    dateRanges: [{ startDate: o.start, endDate: o.end }],
    dimensions: (o.dims || []).map((name) => ({ name })),
    metrics: o.metrics.map((name) => ({ name })),
    limit: o.limit ?? 20,
  };
  if (o.orderBy) body.orderBys = [o.orderBy === 'date' ? { dimension: { dimensionName: 'date' } } : { metric: { metricName: o.orderBy }, desc: true }];
  if (o.eventIn) body.dimensionFilter = { filter: { fieldName: 'eventName', inListFilter: { values: o.eventIn } } };
  return cached('ga:' + JSON.stringify(body), 60, async () => {
    const j = await gfetch<GaReport>(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runReport`, body);
    return (j.rows || []).map((r) => ({ d: (r.dimensionValues || []).map((v) => v.value), m: (r.metricValues || []).map((v) => Number(v.value) || 0) }));
  });
}

/** Personas en el sitio en los últimos 30 minutos, según Google. */
export async function gaRealtime(): Promise<number> {
  const prop = await gaProperty();
  return cached('ga:rt', 1, async () => {
    const j = await gfetch<GaReport>(`https://analyticsdata.googleapis.com/v1beta/properties/${prop}:runRealtimeReport`, { metrics: [{ name: 'activeUsers' }] });
    return Number(j.rows?.[0]?.metricValues?.[0]?.value) || 0;
  });
}
