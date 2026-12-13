import 'server-only';
import { BANNER_STATUS, parseT, slotsOf, type Banner } from './banners';
import { slotById } from '@/lib/ad-slots';
import { zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

const d = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '—');
export const iso = (ms: number | null) => (ms ? new Date(ms - 3 * 36e5).toISOString().slice(0, 10) : '');

/** Resumen en palabras de a quién se le muestra un banner. */
export function targetLabel(b: Banner) {
  const t = parseT(b.target);
  const out: string[] = [];
  if (t.zonas?.length) out.push(t.zonas.map((z) => zoneName(z as ZoneId)).join(', '));
  if (t.ops?.length) out.push(t.ops.map((o) => (o === 'venta' ? 'compra' : o === 'temporario' ? 'temporario' : 'alquiler')).join(' y '));
  if (t.tipos?.length) out.push(t.tipos.join(', '));
  if (t.props?.length) out.push(`${t.props.length} ${t.props.length > 1 ? 'avisos puntuales' : 'aviso puntual'}`);
  if (t.device && t.device !== 'todos') out.push('solo ' + t.device);
  if (t.hours) out.push(`${t.hours[0]} a ${t.hours[1]} h`);
  return out.length ? out.join(' · ') : 'Todo el público';
}
export const slotsLabel = (b: Banner) => slotsOf(b).map((s) => slotById(s)?.name ?? s).join(', ');
export const datesLabel = (b: Banner) => (b.status === 'pendiente' ? `${b.months} ${b.months > 1 ? 'meses' : 'mes'} desde que se pague` : `${d(b.starts_at)} al ${d(b.ends_at)}`);
export const statusPill = (b: Banner) => {
  const cls = b.status === 'activo' ? '' : b.status === 'pendiente' ? 'w' : b.status === 'rechazado' ? 'm' : 'n';
  return { cls, label: BANNER_STATUS[b.status] };
};
export function toFormBanner(b: Banner) {
  return {
    id: b.id, name: b.name, business_id: b.business_id, advertiser: b.advertiser, kind: b.kind, image: b.image, image_m: b.image_m,
    title: b.title, text: b.text, cta: b.cta, link: b.link, color: b.color, slots: slotsOf(b), target: parseT(b.target),
    starts: iso(b.starts_at), ends: iso(b.ends_at), weight: b.weight, cap: b.cap, months: b.months, price: b.price, status: b.status,
  };
}
