import { NextRequest } from 'next/server';
import { db } from '@/lib/server/db';
import { syncFeed } from '@/lib/server/importSync';
import { expireListings, monthlyPlanCharges } from '@/lib/server/billing';
import { matchNew } from '@/lib/server/alerts';
import { expireBanners } from '@/lib/server/banners';
import { importInfo, importOSM } from '@/lib/server/places';
import { checkWatches } from '@/lib/server/watches';
import { dailyMails } from '@/lib/server/notify';
import { personalPushes } from '@/lib/server/push';
import { syncAllIcal } from '@/lib/server/ical';
import { weeklyCron } from '@/lib/server/weekly';

// Tarea diaria: sincroniza los feeds de todos los negocios. En cPanel se agenda en "Trabajos de cron":
//   curl -s "https://inmoya.com.ar/api/cron?key=TU_CLAVE" > /dev/null
// TU_CLAVE es la variable de entorno CRON_KEY de la aplicación.
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const key = process.env.CRON_KEY;
  if (!key || req.nextUrl.searchParams.get('key') !== key) return new Response('No autorizado', { status: 401 });
  const bizs = db().prepare("SELECT id, settings FROM businesses WHERE status = 'activo' AND settings LIKE '%feedUrl%'").all() as { id: number }[];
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
  return new Response(out.join('\n') || 'Sin feeds', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
