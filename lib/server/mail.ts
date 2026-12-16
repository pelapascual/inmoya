import 'server-only';
import nodemailer from 'nodemailer';
import { db, now } from './db';
import { getHomeContent } from './home-content';

// Mails del sitio por el SMTP propio (la casilla hola@inmoya.com.ar del hosting).
// La contraseña va SOLO en la variable de entorno SMTP_PASS de la app en cPanel, nunca en el código.
// Variables opcionales: SMTP_HOST (mail.inmoya.com.ar), SMTP_PORT (465), SMTP_USER (hola@inmoya.com.ar),
// MAIL_FROM_NAME (InmoYa), MAIL_ADMIN (a quién avisar de registros y pagos; si no, la misma casilla).

export const SITE = () => (process.env.SITE_URL || 'https://inmoya.com.ar').replace(/\/$/, '');
export const mailUser = () => process.env.SMTP_USER || 'hola@inmoya.com.ar';
export const mailHost = () => process.env.SMTP_HOST || 'mail.inmoya.com.ar';
export const mailReady = () => !!process.env.SMTP_PASS;
export const adminInbox = () => (process.env.MAIL_ADMIN || mailUser()).split(',').map((s) => s.trim()).filter(Boolean);

let tr: nodemailer.Transporter | null = null;
function transport() {
  if (tr) return tr;
  const port = Number(process.env.SMTP_PORT || 465);
  tr = nodemailer.createTransport({
    host: mailHost(),
    port,
    secure: port === 465,
    auth: { user: mailUser(), pass: process.env.SMTP_PASS },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
  return tr;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type MailBody = {
  title: string;
  intro: string; // texto (se escapa); los saltos de línea se respetan
  button?: { label: string; url: string };
  extra?: string; // texto chico al final (se escapa)
  audience?: 'cliente' | 'negocio';
  unsub?: string; // link para darse de baja (envíos del super admin): va al pie
};

/** Plantilla con el logo, un botón y la invitación a instalar la app. HTML simple que se ve bien en Gmail, Outlook y el celu. */
export function renderMail(b: MailBody) {
  const site = SITE();
  const ig = getHomeContent().social.instagram;
  const igLine = ig ? `<br>Seguinos en Instagram: <a href="https://www.instagram.com/${esc(ig)}/" style="color:#0b7a5e">@${esc(ig)}</a>` : '';
  const appUrl = b.audience === 'negocio' ? `${site}/panel?utm_source=mail&utm_medium=mail&utm_campaign=app` : `${site}/?utm_source=mail&utm_medium=mail&utm_campaign=app`;
  const p = (t: string) => esc(t).replace(/\n/g, '<br>');
  const btn = b.button
    ? `<tr><td style="padding:8px 32px 24px"><a href="${esc(b.button.url)}" style="display:inline-block;background:#5ee0b5;color:#17153b;font-weight:700;text-decoration:none;padding:14px 26px;border-radius:999px;font-size:16px">${esc(b.button.label)}</a></td></tr>`
    : '';
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(b.title)}</title></head>
<body style="margin:0;background:#f2f4f6;font-family:Inter,Segoe UI,Helvetica,Arial,sans-serif;color:#17153b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden">
<tr><td style="background:#17153b;padding:18px 32px"><a href="${site}" style="text-decoration:none"><img src="${site}/icons/app-192.png" width="40" height="40" alt="" style="vertical-align:middle;border-radius:10px"> <span style="vertical-align:middle;font-size:24px;font-weight:700;color:#ffffff;letter-spacing:-0.5px">inmo<span style="color:#5ee0b5">ya</span></span></a><span style="float:right;margin-top:10px;font-size:15px;font-style:italic;color:#5ee0b5">Tu lugar, ya.</span></td></tr>
<tr><td style="padding:28px 32px 8px"><h1 style="margin:0 0 12px;font-size:24px;line-height:1.25">${esc(b.title)}</h1><p style="margin:0 0 12px;font-size:16px;line-height:1.55">${p(b.intro)}</p></td></tr>
${btn}
${b.extra ? `<tr><td style="padding:0 32px 20px;font-size:14px;color:#5b5a78;line-height:1.5">${p(b.extra)}</td></tr>` : ''}
<tr><td style="padding:18px 32px;background:#eafbf4;font-size:14px;line-height:1.5"><b>📲 Tené inmoya en tu celu.</b> Abrí <a href="${appUrl}" style="color:#0b7a5e">${b.audience === 'negocio' ? 'tu panel' : 'inmoya.com.ar'}</a> desde el teléfono y tocá <b>"Instalar"</b> (en iPhone: Compartir → "Agregar a inicio"). Te avisamos al instante, sin ocupar espacio.</td></tr>
<tr><td style="padding:16px 32px;font-size:12px;color:#8a89a3"><b style="color:#17153b">InmoYa · Tu lugar, ya.</b><br>Todas las propiedades en un solo lugar. Si tenés dudas, respondé este mail.${igLine}${b.unsub ? `<br><a href="${esc(b.unsub)}" style="color:#8a89a3">No quiero recibir más estos mails</a>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${b.title}\n\n${b.intro}\n${b.button ? `\n${b.button.label}: ${b.button.url}\n` : ''}${b.extra ? `\n${b.extra}\n` : ''}\nTené inmoya en tu celu: ${appUrl}\n\nInmoYa · Tu lugar, ya.${ig ? `\nInstagram: @${ig}` : ''}\n${b.unsub ? `\nPara no recibir más estos mails: ${b.unsub}\n` : ''}`;
  return { html, text };
}

/**
 * Manda un mail sin frenar nada: si falla, queda anotado en el registro de mails del super admin.
 * Con ref, no se manda dos veces el mismo aviso (por ejemplo un vencimiento).
 */
export async function sendMail(to: string | string[], subject: string, body: MailBody, kind: string, ref?: string, headers?: Record<string, string>) {
  const list = (Array.isArray(to) ? to : [to]).map((x) => x.trim()).filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));
  if (!list.length) return false;
  if (ref && db().prepare("SELECT 1 FROM mail_log WHERE kind = ? AND ref = ? AND status = 'enviado'").get(kind, ref)) return false;
  const log = (status: string, error?: string) => {
    try {
      db().prepare('INSERT INTO mail_log (ts, to_addr, subject, kind, ref, status, error) VALUES (?,?,?,?,?,?,?)').run(now(), list.join(', ').slice(0, 300), subject.slice(0, 200), kind, ref ?? null, status, error?.slice(0, 300) ?? null);
    } catch {}
  };
  if (!mailReady()) { log('sin configurar'); return false; }
  const { html, text } = renderMail(body);
  try {
    await transport().sendMail({ from: { name: process.env.MAIL_FROM_NAME || 'InmoYa', address: mailUser() }, replyTo: mailUser(), to: list, subject, html, text, headers });
    log('enviado');
    return true;
  } catch (e) {
    log('error', e instanceof Error ? e.message : String(e));
    return false;
  }
}

/** Para no esperar al mail en una acción del usuario. */
export const sendLater = (...a: Parameters<typeof sendMail>) => { void sendMail(...a).catch(() => {}); };

export function mailLog(limit = 60) {
  return db().prepare('SELECT * FROM mail_log ORDER BY id DESC LIMIT ?').all(limit) as { id: number; ts: number; to_addr: string; subject: string; kind: string; status: string; error: string | null }[];
}

export async function verifyMail() {
  if (!mailReady()) return 'Falta cargar SMTP_PASS en la aplicación de cPanel.';
  try {
    await transport().verify();
    return '';
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
