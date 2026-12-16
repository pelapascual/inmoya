import { db } from './db';
import { sendMail } from './mail';
import { gconf } from './portal';
import { reportPeople, reportSent, reportToken, reportUrl, type ReportKind } from './reports';
import { addMonths, fmtPeriod, today } from '@/lib/gestion';
import type { GPerson } from './gestion';

/** Manda por mail el reporte del mes a una persona. Devuelve false si no tiene mail. */
export async function mailReport(biz: { id: number; name: string }, kind: ReportKind, p: GPerson, period: string) {
  if (!p.email) return false;
  const token = reportToken(biz.id, kind, p.id, period);
  const mes = fmtPeriod(period).toLowerCase();
  const ok = await sendMail(p.email, `${biz.name}: reporte de ${mes}`, {
    title: `Tu reporte de ${mes}`,
    intro: `Hola ${p.name.split(' ')[0]}, te mandamos el resumen de ingresos y egresos de ${mes}${kind === 'propietario' ? ' de tus propiedades' : ' de tu alquiler'}. Lo podés ver en el link y descargarlo en PDF.\n\n${biz.name}`,
    button: { label: 'Ver el reporte', url: reportUrl(token) },
  }, 'gestion-reporte', `${token}-${period}`);
  if (ok) reportSent(token);
  return ok;
}

/** Envío automático (lo llama el cron todos los días): el día elegido, el reporte del mes anterior a todos los que tienen mail. */
export async function autoReports() {
  const d = today();
  const day = Number(d.slice(8));
  const period = addMonths(d.slice(0, 8) + '01', -1).slice(0, 7);
  const bizs = db().prepare("SELECT id, name FROM businesses WHERE gestion_status IS NOT NULL AND gestion_conf LIKE '%rep_auto%'").all() as { id: number; name: string }[];
  let n = 0;
  for (const b of bizs) {
    const conf = gconf(b);
    if (!conf.rep_auto || (conf.rep_day || 5) > day || conf.rep_last === period) continue;
    const st = db().prepare('SELECT gestion_status, gestion_until FROM businesses WHERE id = ?').get(b.id) as { gestion_status: string; gestion_until: number | null };
    if (!(st.gestion_status === 'cortesia' && !st.gestion_until) && (st.gestion_until ?? 0) < Date.now()) continue;
    const { owners, tenants } = reportPeople(b.id, period);
    for (const p of owners) if (await mailReport(b, 'propietario', p, period)) n++;
    for (const p of tenants) if (await mailReport(b, 'inquilino', p, period)) n++;
    db().prepare('UPDATE businesses SET gestion_conf = ? WHERE id = ?').run(JSON.stringify({ ...conf, rep_last: period }), b.id);
  }
  return n;
}
