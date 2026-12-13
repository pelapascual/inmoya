import 'server-only';
// Calendarios de temporarios: leemos el iCal que exportan Airbnb, Booking, Vrbo, Google Calendar, etc.
// y guardamos los días ocupados en attrs.t_busy. También exportamos el nuestro para que lo importen allá.
import { db, now } from './db';
import { parseJSON } from './listings';
import { addDays, busyToStr, mergeBusy, parseBusy } from '@/lib/temporario';
import type { Attrs } from '@/lib/tipos';

const day = (v: string) => {
  const m = v.match(/(\d{4})(\d{2})(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
};

/** Lee un .ics y devuelve rangos [llegada, salida). Solo mira eventos de los próximos 18 meses. */
export function parseIcs(ics: string): [string, string][] {
  const text = ics.replace(/\r?\n[ \t]/g, '');
  const out: [string, string][] = [];
  const today = new Date().toISOString().slice(0, 10);
  const until = addDays(today, 550);
  for (const ev of text.split('BEGIN:VEVENT').slice(1)) {
    const body = ev.split('END:VEVENT')[0];
    if (/^STATUS:CANCELLED/m.test(body)) continue;
    const s = day(body.match(/^DTSTART[^:]*:(.+)$/m)?.[1] ?? '');
    let e = day(body.match(/^DTEND[^:]*:(.+)$/m)?.[1] ?? '');
    if (!s) continue;
    if (!e || e <= s) e = addDays(s, 1);
    if (e < today || s > until) continue;
    out.push([s, e]);
  }
  return mergeBusy(out);
}

export async function fetchIcs(url: string) {
  if (!/^https:\/\//.test(url)) throw new Error('El link del calendario tiene que empezar con https://');
  const r = await fetch(url, { headers: { 'user-agent': 'inmoya-calendario/1.0', accept: 'text/calendar,*/*' }, signal: AbortSignal.timeout(12000), redirect: 'follow' });
  if (!r.ok) throw new Error(`El calendario respondió ${r.status}`);
  const t = (await r.text()).slice(0, 2_000_000);
  if (!t.includes('BEGIN:VCALENDAR')) throw new Error('Ese link no es un calendario iCal (.ics)');
  return parseIcs(t);
}

export async function syncListingIcal(id: number) {
  const row = db().prepare('SELECT attrs FROM listings WHERE id = ?').get(id) as { attrs: string | null } | undefined;
  if (!row) return null;
  const a = parseJSON<Attrs>(row.attrs ?? '{}', {});
  if (typeof a.t_ical !== 'string' || !a.t_ical) return null;
  try {
    const busy = await fetchIcs(a.t_ical);
    a.t_busy = busyToStr(busy);
    a.t_sync = now();
    delete a.t_err;
  } catch (e) {
    a.t_err = String((e as Error).message).slice(0, 120);
  }
  db().prepare('UPDATE listings SET attrs = ? WHERE id = ?').run(JSON.stringify(a), id);
  return a;
}

/** Cron: sincroniza todos los temporarios activos que tienen calendario. */
export async function syncAllIcal() {
  const ids = db().prepare(`SELECT id FROM listings WHERE op = 'temporario' AND status IN ('activa','reservada','revision','borrador') AND attrs LIKE '%t_ical%'`).all() as { id: number }[];
  let ok = 0;
  for (const { id } of ids) if ((await syncListingIcal(id))?.t_sync) ok++;
  return { total: ids.length, ok };
}

/** Nuestro calendario (.ics) para importar en Airbnb/Booking: días ocupados a mano + los de otros calendarios. */
export function exportIcs(id: number): string | null {
  const row = db().prepare(`SELECT attrs, title FROM listings WHERE id = ? AND op = 'temporario'`).get(id) as { attrs: string | null; title: string | null } | undefined;
  if (!row) return null;
  const a = parseJSON<Attrs>(row.attrs ?? '{}', {});
  const busy = mergeBusy([...parseBusy(a.t_busy), ...parseBusy(a.t_manual)]);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//inmoya//temporarios//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:inmoya ${row.title ?? 'temporario'}`.slice(0, 70)];
  busy.forEach(([s, e], i) => lines.push('BEGIN:VEVENT', `UID:iny-${id}-${s}-${i}@inmoya.com.ar`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${s.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${e.replace(/-/g, '')}`, 'SUMMARY:Ocupado (inmoya)', 'END:VEVENT'));
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
