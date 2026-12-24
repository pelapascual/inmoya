import 'server-only';
import { adminInbox, sendLater, SITE } from './mail';
import { pushAdmins } from './push';

// Avisos al equipo de inmoya cuando pasa algo importante (registros, pagos, pedidos…).
// Salen por mail a MAIL_ADMIN y como notificación a los dispositivos donde un super admin las activó.
// Todo lo demás (consultas, toques en WhatsApp) se ve en Super admin → Lo que va pasando.

export type Aviso = {
  kind: string; // tipo en el registro de mails
  ref: string; // identifica el hecho: no se avisa dos veces lo mismo
  subject: string;
  title: string;
  intro: string;
  button: string;
  path: string; // página del admin que abre
};

// Los formularios abiertos a cualquiera tienen un tope por hora, para que un robot no llene la casilla.
const CAP = 20;
const ABIERTOS = ['aviso_alerta', 'aviso_favorito', 'aviso_tasacion'];
const sent = new Map<string, number[]>();
function capped(kind: string) {
  if (!ABIERTOS.includes(kind)) return false;
  const t = Date.now();
  const last = (sent.get(kind) ?? []).filter((x) => t - x < 3600e3);
  if (last.length >= CAP) return true;
  sent.set(kind, [...last, t]);
  return false;
}

// Doble toque en "Enviar": el segundo llega antes de que el primer mail quede anotado en el registro.
const recent = new Map<string, number>();
function repeated(key: string) {
  const t = Date.now();
  for (const [k, ts] of recent) if (t - ts > 3600e3) recent.delete(k);
  if (recent.has(key)) return true;
  recent.set(key, t);
  return false;
}

/** Avisa sin frenar la acción de la persona: si falla el mail o la notificación, no pasa nada más. */
export function avisar(a: Aviso) {
  if (repeated(`${a.kind}-${a.ref}`) || capped(a.kind)) return;
  sendLater(adminInbox(), a.subject, {
    title: a.title,
    intro: a.intro,
    button: { label: a.button, url: `${SITE()}${a.path}` },
    audience: 'negocio',
  }, a.kind, a.ref);
  pushAdmins(`adm-${a.kind}-${a.ref}`, { title: a.subject, body: a.intro.replace(/\s*\n+\s*/g, ' · ').slice(0, 160), url: a.path, tag: `adm-${a.kind}-${a.ref}` }).catch(() => {});
}
