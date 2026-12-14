import 'server-only';
import crypto from 'node:crypto';
import { getSetting, setSetting } from './db';

// Link secreto del informe para el dueño (la inmo se lo manda por WhatsApp; no hace falta cuenta).
function secret() {
  let s = getSetting<string>('report_secret', '');
  if (!s) { s = crypto.randomBytes(24).toString('hex'); setSetting('report_secret', s); }
  return s;
}
export const reportToken = (listingId: number) => crypto.createHmac('sha256', secret()).update(`informe:${listingId}`).digest('hex').slice(0, 20);
export const reportOk = (listingId: number, t: string | undefined) => {
  if (!t) return false;
  const a = Buffer.from(reportToken(listingId)); const b = Buffer.from(t);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
export const reportPath = (listingId: number) => `/informe/${listingId}?t=${reportToken(listingId)}`;
