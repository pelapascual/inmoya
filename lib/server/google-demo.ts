import 'server-only';
// Datos inventados para ver cómo queda el tablero de Google sin conectar nada.
// Solo se usa si el servidor arranca con GOOGLE_DEMO=1 (nunca en el sitio real).

const Q = ['casas en venta godoy cruz', 'alquiler departamento mendoza', 'inmobiliarias mendoza', 'casa en venta chacras de coria', 'departamentos en alquiler ciudad de mendoza', 'lotes en venta lujan de cuyo', 'casa con pileta mendoza venta', 'alquiler casa guaymallen', 'ph en venta mendoza', 'inmoya', 'casas en venta maipu mendoza', 'departamento 2 dormitorios mendoza venta', 'terreno en venta vistalba', 'alquiler temporario mendoza'];
const P = ['/', '/venta/casas/godoy-cruz', '/alquiler/departamentos/ciudad', '/venta/casas/lujan-de-cuyo', '/propiedad/10012-casa-3-dormitorios-chacras-de-coria', '/venta', '/alquiler', '/venta/terrenos/lujan-de-cuyo', '/propiedad/10007-departamento-2-dormitorios-quinta-seccion'];
const rnd = (i: number, k = 1) => Math.abs(Math.sin(i * 9301 + k * 49297)) ;

export function demo(url: string, body?: Record<string, unknown>): unknown {
  if (url.includes('/sites') && !url.includes('searchAnalytics') && !url.includes('sitemaps')) return { siteEntry: [{ siteUrl: 'sc-domain:inmoya.com.ar', permissionLevel: 'siteOwner' }] };
  if (url.includes('/sitemaps/')) return {};
  if (url.includes('/sitemaps')) return { sitemap: [{ path: 'https://inmoya.com.ar/sitemap.xml', lastDownloaded: new Date(Date.now() - 864e5).toISOString(), contents: [{ type: 'web', submitted: '412' }] }] };
  if (url.includes('urlInspection')) {
    const u = String(body?.inspectionUrl || '');
    const ok = rnd(u.length) > 0.3;
    return { inspectionResult: { indexStatusResult: { verdict: ok ? 'PASS' : 'NEUTRAL', coverageState: ok ? 'Enviada e indexada' : 'Descubierta: actualmente sin indexar', lastCrawlTime: ok ? new Date(Date.now() - 3 * 864e5).toISOString() : undefined } } };
  }
  if (url.includes('searchAnalytics')) {
    const dims = (body?.dimensions as string[]) || [];
    const filtered = !!body?.dimensionFilterGroups;
    const f = filtered ? 0.18 : 1;
    const prev = String(body?.startDate) < new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10) && !dims.length;
    if (!dims.length) return { rows: [{ keys: [], clicks: Math.round((prev ? 610 : 842) * f), impressions: Math.round((prev ? 21400 : 28960) * f), ctr: 0.029, position: prev ? 14.2 : 11.8 }] };
    if (dims[0] === 'date') {
      const s = new Date(String(body!.startDate)).getTime();
      const e = new Date(String(body!.endDate)).getTime();
      const rows = [];
      for (let t = s, i = 0; t <= e; t += 864e5, i++) rows.push({ keys: [new Date(t).toISOString().slice(0, 10)], clicks: Math.round((18 + i * 0.6 + rnd(i) * 14) * f), impressions: 900 + i * 20, ctr: 0.03, position: 12 });
      return { rows };
    }
    if (dims[0] === 'device') return { rows: [{ keys: ['MOBILE'], clicks: 612 * f, impressions: 1, ctr: 0, position: 1 }, { keys: ['DESKTOP'], clicks: 201 * f, impressions: 1, ctr: 0, position: 1 }, { keys: ['TABLET'], clicks: 29 * f, impressions: 1, ctr: 0, position: 1 }] };
    const src = dims[0] === 'page' ? P.map((p) => 'https://inmoya.com.ar' + p) : Q;
    const lim = Math.min(Number(body?.rowLimit) || 25, src.length);
    return { rows: src.slice(0, lim).map((k, i) => { const imp = Math.round((3400 / (i + 1) + rnd(i) * 300) * f); const pos = 3 + i * 1.4 + rnd(i, 2) * 4; const ctr = Math.max(0.004, 0.32 / pos); return { keys: [k], clicks: Math.round(imp * ctr), impressions: imp, ctr, position: pos }; }) };
  }
  if (url.includes('accountSummaries')) return { accountSummaries: [{ propertySummaries: [{ property: 'properties/123456789', displayName: 'inmoya' }] }] };
  if (url.includes('runRealtimeReport')) return { rows: [{ metricValues: [{ value: '7' }] }] };
  if (url.includes('runReport')) {
    const dims = ((body?.dimensions as { name: string }[]) || []).map((d) => d.name);
    const prev = String((body?.dateRanges as { startDate: string }[])[0].startDate) < new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
    const row = (d: string[], m: number[]) => ({ dimensionValues: d.map((value) => ({ value })), metricValues: m.map((v) => ({ value: String(v) })) });
    if (!dims.length) return { rows: [prev ? row([], [2380, 3120, 10400, 2380 * 95, 61, 1900]) : row([], [3145, 4210, 14880, 3145 * 118, 87, 2510])] };
    const lists: Record<string, [string, number][]> = {
      sessionDefaultChannelGroup: [['Organic Search', 1820], ['Direct', 1100], ['Organic Social', 760], ['Referral', 330], ['Unassigned', 200]],
      city: [['Mendoza', 1210], ['Godoy Cruz', 620], ['Guaymallén', 410], ['Luján de Cuyo', 290], ['Buenos Aires', 240], ['Maipú', 180], ['Córdoba', 70]],
      deviceCategory: [['mobile', 2310], ['desktop', 760], ['tablet', 75]],
      pagePath: P.map((p, i) => [p, Math.round(3800 / (i + 1))]),
      eventName: [['whatsapp', 64], ['consulta', 23], ['compartir', 19], ['llamada', 11], ['alerta_precio', 9], ['app_instalada', 6]],
    };
    if (dims[0] === 'date') {
      const s = new Date(String((body!.dateRanges as { startDate: string }[])[0].startDate)).getTime();
      const rows = [];
      for (let t = s, i = 0; t <= Date.now(); t += 864e5, i++) rows.push(row([new Date(t).toISOString().slice(0, 10).replace(/-/g, '')], [Math.round(80 + i * 1.5 + rnd(i) * 40)]));
      return { rows };
    }
    return { rows: (lists[dims[0]] || []).map(([k, v]) => row([k], [v])) };
  }
  return {};
}
