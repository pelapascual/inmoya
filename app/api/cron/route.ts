import { mpConf } from '@/lib/server/payconf';
import { retryInvoices } from '@/lib/server/arca';
import { mailPausedUnpaid } from '@/lib/server/notify';
import { NextRequest } from 'next/server';
import { db } from '@/lib/server/db';
import { syncFeed } from '@/lib/server/importSync';
import { expireListings, monthlyPlanCharges, pauseUnpaid } from '@/lib/server/billing';
import { matchNew } from '@/lib/server/alerts';
import { expireBanners } from '@/lib/server/banners';
import { importInfo, importOSM } from '@/lib/server/places';
import { checkWatches } from '@/lib/server/watches';
import { dailyMails } from '@/lib/server/notify';
import { personalPushes } from '@/lib/server/push';
import { syncAllIcal } from '@/lib/server/ical';
import { weeklyCron } from '@/lib/server/weekly';
import { updateIndices } from '@/lib/server/indices';
import { autoReports } from '@/lib/server/report-mail';
import { campaignsCron } from '@/lib/server/campaigns';

// Tarea diaria: sincroniza los feeds de todos los negocios. En cPanel se agenda en "Trabajos de cron":
//   curl -s "https://inmoya.com.ar/api/cron?key=TU_CLAVE" > /dev/null
// TU_CLAVE es la variable de entorno CRON_KEY de la aplicación.
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const key = process.env.CRON_KEY;
  if (!key || req.nextUrl.searchParams.get('key') !== key) return new Response('No autorizado', { status: 401 });
  const bizs = db().prepare("SELECT id, settings FROM businesses WHERE status = 'activo' AND import_off = 0 AND settings LIKE '%feedUrl%'").all() as { id: number }[];
  const out: string[] = [`Avisos vencidos: ${expireListings()}`, `Coincidencias de alertas: ${matchNew()}`];
  expireBanners();
  out.push(`Favoritos con novedades: ${checkWatches()}`);
  // El día 1 de cada mes se generan solas las cuotas de los planes.
  if (new Date().getDate() === 1) out.push(`Cuotas generadas: ${monthlyPlanCharges()}`);
  // Lugares del mapa: una vez por mes (o la primera vez).
  const pi = importInfo();
  if (!pi || Date.now() - pi.at > 30 * 864e5) out.push(`Lugares: ${(await importOSM()).msg}`);
  for (const b of bizs) out.push(`${b.id}: ${await syncFeed(b.id)}`);
  const cal = await syncAllIcal();
  out.push(`Calendarios de temporarios: ${cal.ok} de ${cal.total}`);
  out.push(`Notificaciones personales: ${await personalPushes()}`);
  out.push(`Mails enviados: ${await dailyMails()}`);
  out.push(`Resumen semanal: ${await weeklyCron()}`);
  out.push(`Mails a usuarios: ${campaignsCron()}`);
  // Planes impagos (solo si el interruptor está prendido en Cobro automático) y facturas que quedaron sin emitir.
  const mc = mpConf();
  if (mc.pause_on) { const p = pauseUnpaid(mc.grace_days); p.forEach(mailPausedUnpaid); out.push(`Negocios pausados por falta de pago: ${p.length}`); }
  out.push(`Facturas reintentadas: ${await retryInvoices()}`);
  // Índices para los aumentos de inmoya Gestión (IPC, ICL, CER).
  const ix = await updateIndices();
  out.push(`Índices: ${Object.entries(ix.ok).map(([k, n]) => `${k} ${n}`).join(', ') || 'sin novedades'}${Object.keys(ix.err).length ? ` · errores: ${Object.entries(ix.err).map(([k, e]) => `${k} ${e}`).join(', ')}` : ''}`);
  try { out.push(`Reportes de Gestión enviados: ${await autoReports()}`); } catch (e) { out.push(`Reportes de Gestión: ${e instanceof Error ? e.message : e}`); }
  return new Response(out.join('\n') || 'Sin feeds', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
