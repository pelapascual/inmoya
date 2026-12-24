import 'server-only';
import { db, now } from './db';
import { SITE, sendLater, sendMail } from './mail';
import { avisar } from './avisos';
import { money, payPath, type Charge } from './billing';
import { pendingHits, markSent } from './alerts';
import { pendingWatchEvents, markWatchSent } from './watches';
import { kindLabel } from '@/lib/plans';
import { PUBLIC_OFFSET } from './listings';

// Todos los mails que manda el sitio, en un solo lugar.

const DAY = 864e5;
const bizOf = (id: number) => db().prepare('SELECT b.id, b.name, b.email, b.kind, b.whatsapp, u.email owner FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = ?').get(id) as
  | { id: number; name: string; email: string | null; kind: string; whatsapp: string | null; owner: string }
  | undefined;
const bizMail = (b: { email: string | null; owner: string }) => b.email || b.owner;
const fecha = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' });

/** Alta de un negocio: bienvenida para el negocio y aviso al equipo. */
export function mailSignup(bizId: number) {
  const b = bizOf(bizId);
  if (!b) return;
  const site = SITE();
  sendLater(bizMail(b), `¡Bienvenido a inmoya, ${b.name}!`, {
    title: `¡Listo, ${b.name} ya está en inmoya!`,
    intro: 'Ya podés cargar tus propiedades, ver quién mira cada aviso y responder consultas desde tu panel.\n\nTe recomendamos empezar por completar tu perfil (logo, WhatsApp y zonas) y cargar o importar tus propiedades.',
    button: { label: 'Ir a mi panel', url: `${site}/panel?utm_source=mail&utm_medium=mail&utm_campaign=bienvenida` },
    extra: 'Si tenés dudas, respondé este mail y te ayudamos.',
    audience: 'negocio',
  }, 'bienvenida', String(bizId));
  avisar({
    kind: 'aviso_registro', ref: String(bizId),
    subject: `Nuevo registro: ${b.name} (${kindLabel(b.kind)})`,
    title: 'Se sumó un negocio nuevo',
    intro: `${b.name}\n${kindLabel(b.kind)}\nMail: ${bizMail(b)}${b.whatsapp ? `\nWhatsApp: ${b.whatsapp}` : ''}`,
    button: 'Verlo en el admin', path: '/admin/negocios',
  });
}

const chargeOf = (id: number) => db().prepare('SELECT * FROM charges WHERE id = ?').get(id) as Charge | undefined;

/** El negocio subió el comprobante: confirmación para el negocio y aviso al equipo para revisarlo. */
export function mailReceipt(chargeId: number) {
  const c = chargeOf(chargeId);
  const b = c && bizOf(c.business_id);
  if (!c || !b) return;
  sendLater(bizMail(b), `Recibimos tu comprobante: ${c.concept}`, {
    title: 'Recibimos tu comprobante',
    intro: `${c.concept}\nMonto: ${money(c.amount)}\n\nLo revisamos y te avisamos apenas quede aprobado.`,
    button: { label: 'Ver mis pagos', url: `${SITE()}${payPath(c.kind)}` },
    audience: 'negocio',
  }, 'pago_recibido', `${chargeId}-${c.informed_at ?? ''}`);
  avisar({
    kind: 'aviso_pago', ref: `${chargeId}-${c.informed_at ?? ''}`,
    subject: `Pago para revisar: ${b.name} · ${money(c.amount)}`,
    title: 'Hay un comprobante para revisar',
    intro: `${b.name}\n${c.concept}\nMonto: ${money(c.amount)}`,
    button: 'Revisar en Cobros', path: '/admin/cobros',
  });
}

/** Entró un pago solo, por Mercado Pago (los que se aprueban a mano ya los vio el equipo). */
export function avisarPagoMP(chargeId: number) {
  const c = chargeOf(chargeId);
  const b = c && bizOf(c.business_id);
  if (!c || !b || !/^(mercadopago|mp_)/.test(c.method ?? '')) return;
  avisar({
    kind: 'aviso_cobrado', ref: String(chargeId),
    subject: `Pago recibido: ${b.name} · ${money(c.amount)}`,
    title: 'Entró un pago por Mercado Pago',
    intro: `${b.name}\n${c.concept}\nMonto: ${money(c.amount)}`,
    button: 'Verlo en Cobros', path: '/admin/cobros?tab=todos',
  });
}

export function mailApproved(chargeId: number) {
  const c = chargeOf(chargeId);
  const b = c && bizOf(c.business_id);
  if (!c || !b) return;
  sendLater(bizMail(b), `Pago aprobado: ${c.concept}`, {
    title: '¡Pago aprobado! ✓',
    intro: `${c.concept}\nMonto: ${money(c.amount)}\n\nYa quedó activo. ¡Gracias!`,
    button: { label: 'Ir a mi panel', url: `${SITE()}${c.kind === 'gestion' ? '/gestion' : '/panel'}` },
    audience: 'negocio',
  }, 'pago_aprobado', String(chargeId));
}

export function mailRejected(chargeId: number) {
  const c = chargeOf(chargeId);
  const b = c && bizOf(c.business_id);
  if (!c || !b) return;
  sendLater(bizMail(b), `Revisá tu pago: ${c.concept}`, {
    title: 'No pudimos confirmar tu pago',
    intro: `${c.concept}\nMonto: ${money(c.amount)}\nMotivo: ${c.reject_reason || 'No encontramos la transferencia.'}\n\nPodés volver a subir el comprobante desde tu panel.`,
    button: { label: 'Ver mis pagos', url: `${SITE()}${payPath(c.kind)}` },
    audience: 'negocio',
  }, 'pago_rechazado', `${chargeId}-${now()}`);
}

/** Tarea diaria: vencimientos de cobros y de avisos, alertas de búsqueda y novedades de favoritos. */
export async function dailyMails() {
  const t = now();
  let n = 0;
  const site = SITE();
  // Cobros que vencen en los próximos 3 días o ya vencieron (un aviso por cobro y por estado).
  const charges = db().prepare("SELECT * FROM charges WHERE status IN ('pendiente','rechazado') AND due_at IS NOT NULL AND due_at < ?").all(t + 3 * DAY) as Charge[];
  for (const c of charges) {
    const b = bizOf(c.business_id);
    if (!b) continue;
    const vencido = (c.due_at ?? 0) < t;
    if (await sendMail(bizMail(b), vencido ? `Pago vencido: ${c.concept}` : `Vence pronto: ${c.concept}`, {
      title: vencido ? 'Tenés un pago vencido' : 'Tenés un pago por vencer',
      intro: `${c.concept}\nMonto: ${money(c.amount)}\n${vencido ? 'Venció' : 'Vence'} el ${fecha(c.due_at!)}.\n\nPodés pagar por transferencia y subir el comprobante desde tu panel.`,
      button: { label: 'Pagar ahora', url: `${site}${payPath(c.kind)}?c=${c.id}` },
      audience: 'negocio',
    }, 'vencimiento', `${c.id}-${vencido ? 'vencido' : 'pronto'}`)) n++;
  }
  // Avisos pagos que vencen en 3 días.
  const ls = db().prepare("SELECT l.id, l.title, l.tipo, l.barrio, l.paid_until, l.business_id FROM listings l WHERE l.status = 'activa' AND l.paid_until IS NOT NULL AND l.paid_until BETWEEN ? AND ?").all(t, t + 3 * DAY) as { id: number; title: string | null; tipo: string; barrio: string | null; paid_until: number; business_id: number }[];
  for (const l of ls) {
    const b = bizOf(l.business_id);
    if (!b) continue;
    const name = l.title || `${l.tipo}${l.barrio ? ' en ' + l.barrio : ''}`;
    if (await sendMail(bizMail(b), `Tu aviso vence el ${fecha(l.paid_until)}`, {
      title: 'Tu aviso está por vencer',
      intro: `${name}\nVence el ${fecha(l.paid_until)}. Renovalo para que siga apareciendo en las búsquedas.`,
      button: { label: 'Renovar aviso', url: `${site}/panel/propiedades/${l.id}` },
      audience: 'negocio',
    }, 'aviso_vence', `${l.id}-${l.paid_until}`)) n++;
  }
  // Alertas de búsqueda: un mail por alerta con todo lo nuevo.
  const hits = pendingHits(500).filter((h) => h.email);
  const byAlert = new Map<number, typeof hits>();
  for (const h of hits) byAlert.set(h.alert_id, [...(byAlert.get(h.alert_id) || []), h]);
  for (const [aid, hs] of byAlert) {
    const h0 = hs[0];
    const lines = hs.slice(0, 8).map((h) => `• ${h.title || h.tipo}${h.barrio ? ' en ' + h.barrio : ''}: ${site}/propiedad/${h.listing_id + PUBLIC_OFFSET}?utm_source=mail&utm_medium=alerta`);
    const ok = await sendMail(h0.email!, hs.length === 1 ? 'Entró algo para tu búsqueda' : `Entraron ${hs.length} propiedades para tu búsqueda`, {
      title: hs.length === 1 ? '¡Entró algo que te puede gustar!' : `¡Entraron ${hs.length} propiedades nuevas!`,
      intro: `Tu búsqueda: ${h0.summary}\n\n${lines.join('\n')}`,
      button: { label: 'Ver la búsqueda', url: `${site}/mis-alertas?utm_source=mail&utm_medium=alerta` },
      extra: `Si ya no querés estos avisos: ${site}/alerta/baja/${h0.token}`,
    }, 'alerta', `${aid}-${hs.map((h) => h.listing_id).join(',')}`.slice(0, 200));
    if (ok) { for (const h of hs) markSent(aid, h.listing_id); n++; }
  }
  // Favoritos: bajó de precio, se reservó, volvió a estar.
  for (const e of pendingWatchEvents(500).filter((x) => x.email)) {
    const name = e.title || `${e.tipo}${e.barrio ? ' en ' + e.barrio : ''}`;
    const cur = (v: number | null) => (e.op === 'venta' ? 'USD ' + Math.round(v ?? 0).toLocaleString('es-AR') : money(v ?? 0));
    const txt = e.kind === 'baja' ? `¡Bajó de precio! Antes ${cur(e.old_price)}, ahora ${cur(e.new_price)}.` : e.kind === 'reservada' ? 'Se reservó. Si se libera te avisamos.' : e.kind === 'vendida' ? 'Ya no está disponible.' : e.kind === 'pausada' ? 'La sacaron de la vidriera por ahora. Si vuelve, te avisamos.' : e.kind === 'retirada' ? 'La dieron de baja. Mirá las parecidas en inmoya.' : '¡Volvió a estar disponible!';
    const ok = await sendMail(e.email!, e.kind === 'baja' ? `Bajó de precio: ${name}` : `Novedades de tu favorita: ${name}`, {
      title: e.kind === 'baja' ? '¡Bajó de precio una de tus favoritas!' : 'Novedades de una de tus favoritas',
      intro: `${name}\n${txt}`,
      button: { label: 'Ver la propiedad', url: `${site}/propiedad/${e.listing_id}?utm_source=mail&utm_medium=favorito` },
      extra: 'Te avisamos porque la guardaste en favoritos en inmoya.',
    }, 'favorito', String(e.id));
    if (ok) { markWatchSent(e.id); n++; }
  }
  return n;
}

/** Se pausaron los avisos de un negocio porque no entró el pago del plan. */
export function mailPausedUnpaid(bizId: number) {
  const b = bizOf(bizId);
  if (!b) return;
  sendLater(bizMail(b), 'Pausamos tus avisos de inmoya', {
    title: 'Tus avisos quedaron en pausa',
    intro: 'No nos entró el pago de tu plan, así que pausamos los avisos que dependen de él. No se borró nada.\n\nApenas se acredite el pago, vuelven a publicarse solos.',
    button: { label: 'Pagar ahora', url: `${SITE()}/panel/pagos` },
    audience: 'negocio',
  }, 'plan_impago', `${bizId}-${new Date().toISOString().slice(0, 10)}`);
}
