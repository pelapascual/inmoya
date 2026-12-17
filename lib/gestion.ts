// Inmoya Gestión: constantes y cuentas que sirven tanto en el servidor como en pantalla.

export const ROLES = [
  { id: 'inquilino', label: 'Inquilino', plural: 'Inquilinos' },
  { id: 'propietario', label: 'Propietario', plural: 'Propietarios' },
  { id: 'garante', label: 'Garante', plural: 'Garantes' },
  { id: 'contacto', label: 'Otro contacto', plural: 'Otros contactos' },
] as const;
export type Role = (typeof ROLES)[number]['id'];
export const roleLabel = (r: string) => ROLES.find((x) => x.id === r)?.label ?? r;

export const UNIT_TIPOS = ['Casa', 'Depto', 'PH', 'Oficina', 'Local', 'Consultorio', 'Cochera', 'Galpon', 'Fondo', 'Quinta', 'Cabaña', 'Finca', 'Terreno', 'Otro'] as const;
export const unitTipoLabel = (t: string) => ({ Depto: 'Departamento', Galpon: 'Galpón o depósito', Quinta: 'Casa de fin de semana', Fondo: 'Fondo de comercio o negocio', Finca: 'Finca o campo' } as Record<string, string>)[t] ?? t;

export const MODALIDADES = [
  { id: 'mensual', label: 'Alquiler mensual' },
  { id: 'temporario', label: 'Alquiler temporario' },
  { id: 'comercial', label: 'Alquiler comercial' },
] as const;
export const CHANNELS = [
  { id: 'directo', label: 'Directo' },
  { id: 'inmoya', label: 'inmoya' },
  { id: 'airbnb', label: 'Airbnb' },
  { id: 'booking', label: 'Booking' },
  { id: 'otro', label: 'Otro' },
] as const;
export const channelLabel = (c: string) => CHANNELS.find((x) => x.id === c)?.label ?? c;
export const modalidadLabel = (m: string) => MODALIDADES.find((x) => x.id === m)?.label ?? m;

/**
 * Cómo se actualiza el alquiler. Desde el DNU 70/2023 el índice y la frecuencia los pactan las partes:
 * los más usados son IPC (INDEC), ICL (BCRA), CER, Casa Propia o un porcentaje fijo.
 */
export const INDICES = [
  { id: 'ipc', label: 'IPC (inflación, INDEC)', short: 'IPC' },
  { id: 'icl', label: 'ICL (BCRA)', short: 'ICL' },
  { id: 'cer', label: 'CER (BCRA)', short: 'CER' },
  { id: 'casa_propia', label: 'Coeficiente Casa Propia', short: 'Casa Propia' },
  { id: 'fijo', label: 'Porcentaje fijo pactado', short: '% fijo' },
  { id: 'sin', label: 'Sin ajuste', short: 'Sin ajuste' },
] as const;
export const indexLabel = (i: string) => INDICES.find((x) => x.id === i)?.label ?? i;
export const indexShort = (i: string) => INDICES.find((x) => x.id === i)?.short ?? i;
export const EVERY = [1, 2, 3, 4, 6, 12] as const;
export const everyLabel = (n: number) => ({ 1: 'Todos los meses', 2: 'Cada 2 meses', 3: 'Cada 3 meses', 4: 'Cada 4 meses', 6: 'Cada 6 meses', 12: 'Una vez por año' } as Record<number, string>)[n] ?? `Cada ${n} meses`;

export const EXPENSE_CATS = [
  { id: 'impuestos', label: 'Impuestos' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'gastos', label: 'Gastos' },
  { id: 'reparaciones', label: 'Reparaciones' },
  { id: 'otros', label: 'Otros' },
] as const;
export const catLabel = (c: string) => EXPENSE_CATS.find((x) => x.id === c)?.label ?? c;

/** Cada gasto tiene un tipo, y cada tipo una categoría. */
export const BILLS = [
  { id: 'municipal', label: 'Tasa municipal', cat: 'impuestos' },
  { id: 'rentas', label: 'Impuesto inmobiliario (Rentas)', cat: 'impuestos' },
  { id: 'impuesto_otro', label: 'Otro impuesto', cat: 'impuestos' },
  { id: 'agua', label: 'Agua', cat: 'servicios' },
  { id: 'luz', label: 'Luz', cat: 'servicios' },
  { id: 'gas', label: 'Gas', cat: 'servicios' },
  { id: 'internet', label: 'Internet o cable', cat: 'servicios' },
  { id: 'expensas', label: 'Expensas', cat: 'gastos' },
  { id: 'seguro', label: 'Seguro', cat: 'gastos' },
  { id: 'mantenimiento', label: 'Mantenimiento o limpieza', cat: 'gastos' },
  { id: 'plomeria', label: 'Plomería', cat: 'reparaciones' },
  { id: 'electricidad', label: 'Electricidad', cat: 'reparaciones' },
  { id: 'gasista', label: 'Gas (gasista)', cat: 'reparaciones' },
  { id: 'artefactos', label: 'Artefactos y electrodomésticos', cat: 'reparaciones' },
  { id: 'albanileria', label: 'Albañilería, pintura o techos', cat: 'reparaciones' },
  { id: 'reparacion', label: 'Otra reparación', cat: 'reparaciones' },
  { id: 'otro', label: 'Otro', cat: 'otros' },
] as const;
export const catOf = (kind: string) => BILLS.find((x) => x.id === kind)?.cat ?? 'otros';
export const billLabel = (k: string) => BILLS.find((x) => x.id === k)?.label ?? k;
export const PAYERS = [
  { id: 'inquilino', label: 'Inquilino' },
  { id: 'propietario', label: 'Propietario' },
  { id: 'inmobiliaria', label: 'Lo pagamos nosotros' },
] as const;
export const payerLabel = (p: string) => PAYERS.find((x) => x.id === p)?.label ?? p;
/** Un gasto se puede repartir entre inquilino y propietario: quien lo paga se hace cargo de su % y el resto le toca al otro. */
export const otherPayer = (p: string) => (p === 'inquilino' ? 'propietario' : p === 'propietario' ? 'inquilino' : null);
const shareOf = (b: { payer: string; share?: number | null }) => (b.share == null || b.share >= 100 || !otherPayer(b.payer) ? 100 : Math.max(0, Math.round(b.share)));
/** Cuánto de un gasto le toca a alguien (inquilino, propietario o inmobiliaria). */
export function billPart(b: { payer: string; amount: number; share?: number | null }, who: string) {
  const mine = Math.round((b.amount * shareOf(b)) / 100);
  return who === b.payer ? mine : who === otherPayer(b.payer) ? b.amount - mine : 0;
}
/** "Inquilino" o, si está repartido, "Inquilino 70% · Propietario 30%". */
export const payerText = (b: { payer: string; share?: number | null }) => {
  const s = shareOf(b);
  return s >= 100 ? payerLabel(b.payer) : `${payerLabel(b.payer)} ${s}% · ${payerLabel(otherPayer(b.payer)!)} ${100 - s}%`;
};

export const CURRENCIES = [{ id: 'ARS', label: 'Pesos' }, { id: 'USD', label: 'Dólares' }] as const;
export const money = (n: number, cur = 'ARS') => (cur === 'USD' ? 'US$ ' : '$ ') + Math.round(n).toLocaleString('es-AR');

// ——— Fechas (texto AAAA-MM-DD, hora de Argentina) ———
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
export const thisPeriod = () => today().slice(0, 7);
export function addMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d || 1, last));
  return t.toISOString().slice(0, 10);
}
export const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
export const fmtDate = (d: string | null | undefined) => (d ? new Date(d + 'T12:00:00Z').toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
export const fmtPeriod = (p: string) => {
  const s = new Date(p + '-15T12:00:00Z').toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Fecha del próximo ajuste: el último (o el inicio) más la frecuencia pactada. */
export function nextAdjust(c: { start: string; end: string; last_adjust: string | null; index_kind: string; index_every: number }) {
  if (c.index_kind === 'sin' || !c.index_every) return null;
  const d = addMonths(c.last_adjust || c.start, c.index_every);
  return d < c.end ? d : null;
}

/** Período (AAAA-MM) y vencimiento de cada cuota entre el inicio y el fin del contrato. */
export function periods(start: string, end: string, payDay: number) {
  const out: { period: string; due: string }[] = [];
  let p = start.slice(0, 7);
  const last = end.slice(0, 7);
  for (let i = 0; i < 240 && p <= last; i++) {
    if (!(p === last && end.slice(8) === '01' && start.slice(0, 7) !== last)) {
      const [y, m] = p.split('-').map(Number);
      const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
      out.push({ period: p, due: `${p}-${String(Math.min(Math.max(1, payDay), dim)).padStart(2, '0')}` });
    }
    p = addMonths(p + '-01', 1).slice(0, 7);
  }
  return out;
}

// ——— Mensajes listos para mandar por WhatsApp ———
export type MsgCtx = { tenant: string; unit: string; biz: string; amount?: string; period?: string; due?: string; newAmount?: string; pct?: string; from?: string; end?: string; bill?: string };
export const TEMPLATES: { id: string; label: string; text: (c: MsgCtx) => string }[] = [
  { id: 'recordatorio', label: 'Recordatorio de pago', text: (c) => `¡Hola ${c.tenant}! Te recordamos que el alquiler de ${c.unit} de ${c.period} (${c.amount}) vence el ${c.due}. Cuando pagues, mandanos el comprobante por acá. ¡Gracias! ${c.biz}` },
  { id: 'vencido', label: 'Alquiler vencido', text: (c) => `¡Hola ${c.tenant}! Todavía no registramos el pago del alquiler de ${c.unit} de ${c.period} (${c.amount}), que venció el ${c.due}. Si ya lo pagaste, mandanos el comprobante y lo anotamos. ¡Gracias! ${c.biz}` },
  { id: 'recibido', label: 'Pago recibido', text: (c) => `¡Hola ${c.tenant}! Recibimos el pago del alquiler de ${c.unit} de ${c.period} (${c.amount}). ¡Gracias! ${c.biz}` },
  { id: 'aumento', label: 'Aviso de aumento', text: (c) => `¡Hola ${c.tenant}! Te avisamos que, según tu contrato, desde ${c.from} el alquiler de ${c.unit} pasa a ${c.newAmount}${c.pct ? ` (ajuste del ${c.pct})` : ''}. Cualquier duda, escribinos. ${c.biz}` },
  { id: 'fin', label: 'Fin de contrato', text: (c) => `¡Hola ${c.tenant}! Te recordamos que tu contrato de ${c.unit} termina el ${c.end}. ¿Querés que hablemos de la renovación? ${c.biz}` },
  { id: 'boleta', label: 'Impuesto o servicio a pagar', text: (c) => `¡Hola ${c.tenant}! Te recordamos que ${c.bill} de ${c.unit}${c.amount ? ` (${c.amount})` : ''} vence el ${c.due}. Cuando lo pagues, mandanos el comprobante. ¡Gracias! ${c.biz}` },
];
export const templateLabel = (id: string) => TEMPLATES.find((t) => t.id === id)?.label ?? ({ libre: 'Mensaje', liquidacion: 'Liquidación', recibo: 'Recibo', reporte: 'Reporte del mes', gasto: 'Gasto', link: 'Link del inquilino', datos: 'Datos del inquilino', 'aviso-pago': 'Aviso de pago', 'pago-mp': 'Pago con Mercado Pago' } as Record<string, string>)[id] ?? id;
