'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin, requireBusiness } from '../auth';
import { setSetting } from '../db';
import { payInfo } from '../billing';
import { arcaConf, mpConf, saveArcaConf, saveMpConf } from '../payconf';
import { mpCancelSub, mpSubscribe, mpWhoAmI } from '../mp';
import { arcaTest, checkCert, generateCsr, invoiceCharge } from '../arca';

const P = '/admin/cobro-automatico';
const go = (q: Record<string, string>) => redirect(`${P}?${new URLSearchParams(q)}`);

// ——— Mercado Pago ———
export async function saveMp(fd: FormData) {
  await requireAdmin();
  const c = mpConf();
  const tok = String(fd.get('token') || '').trim();
  const sec = String(fd.get('secret') || '').trim();
  if (tok && !/^(APP_USR|TEST)-[\w-]{20,}$/.test(tok)) go({ err: 'Ese no parece un Access Token de Mercado Pago (empieza con APP_USR-).' });
  saveMpConf({
    token: fd.get('del_token') === 'on' ? '' : tok || c.token,
    secret: fd.get('del_secret') === 'on' ? '' : sec || c.secret,
    subs_on: fd.get('subs_on') === 'on',
    pause_on: fd.get('pause_on') === 'on',
    grace_days: Math.max(1, Math.min(30, Number(fd.get('grace_days')) || 5)),
    test: false,
  });
  setSetting('pay', { ...payInfo(), mp_on: fd.get('mp_on') === 'on' });
  revalidatePath(P);
  go({ ok: 'Mercado Pago guardado.' });
}

export async function testMp() {
  await requireAdmin();
  let msg = '';
  try { msg = `Conectado a la cuenta ${await mpWhoAmI()}.`; } catch (e) { go({ err: `No pudimos conectar: ${(e as Error).message}` }); }
  go({ ok: msg });
}

// ——— ARCA ———
export async function saveArca(fd: FormData) {
  await requireAdmin();
  const c = arcaConf();
  const t = (k: string, max = 120) => String(fd.get(k) || '').trim().slice(0, max);
  const cuit = t('cuit', 13).replace(/\D/g, '');
  if (cuit && cuit.length !== 11) go({ err: 'El CUIT tiene que tener 11 números.', tab: 'arca' });
  const pv = Math.max(0, Math.min(99999, Number(t('pv', 5)) || 0));
  const next = { ...c, cuit, razon: t('razon'), domicilio: t('domicilio', 160), inicio: t('inicio', 10), iibb: t('iibb', 30), pv, cond: (t('cond') === 'ri' ? 'ri' : 'monotributo') as 'ri' | 'monotributo', prod: fd.get('prod') !== 'homo', on: fd.get('on') === 'on' };
  if (next.on && !(next.cuit && next.pv && next.key && next.crt && next.razon)) { next.on = false; saveArcaConf(next); go({ err: 'Guardado, pero la factura sigue apagada: faltan datos o el certificado.', tab: 'arca' }); }
  saveArcaConf(next);
  if (next.cond !== c.cond) revalidatePath('/', 'layout'); // cambia el "+ IVA" de los precios en todo el sitio
  revalidatePath(P);
  go({ ok: 'Datos de facturación guardados.', tab: 'arca' });
}

export async function makeCsr(fd: FormData) {
  await requireAdmin();
  const c = arcaConf();
  if (!c.cuit || !c.razon) go({ err: 'Primero cargá y guardá el CUIT y la razón social.', tab: 'arca' });
  if (c.crt && fd.get('confirm') !== 'on') go({ err: 'Ya hay un certificado cargado. Marcá la casilla para generar uno nuevo (el actual deja de servir).', tab: 'arca' });
  const { key, csr } = generateCsr(c);
  saveArcaConf({ ...c, key, csr, crt: '', on: false });
  setSetting('arca_ta', null);
  go({ ok: 'Listo: bajá el pedido (archivo .csr) y subilo en ARCA.', tab: 'arca' });
}

export async function uploadCrt(fd: FormData) {
  await requireAdmin();
  const c = arcaConf();
  const f = fd.get('crt');
  let pem = String(fd.get('crt_text') || '').trim();
  if (f instanceof File && f.size) pem = (await f.text()).trim();
  if (!pem.includes('BEGIN CERTIFICATE')) go({ err: 'Subí el archivo del certificado que te dio ARCA (.crt o .pem).', tab: 'arca' });
  if (!c.key) go({ err: 'Primero generá el pedido de certificado.', tab: 'arca' });
  let info: { vto: Date } | null = null;
  try { info = checkCert(pem, c.key); } catch (e) { go({ err: (e as Error).message, tab: 'arca' }); }
  saveArcaConf({ ...c, crt: pem });
  setSetting('arca_ta', null);
  go({ ok: `Certificado cargado. Vence el ${info!.vto.toLocaleDateString('es-AR')}.`, tab: 'arca' });
}

export async function testArca() {
  await requireAdmin();
  let msg = '';
  try { msg = await arcaTest(); } catch (e) { go({ err: `No pudimos conectar con ARCA: ${(e as Error).message}`, tab: 'arca' }); }
  go({ ok: msg, tab: 'arca' });
}

export async function invoiceNow(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get('charge'));
  const r = await invoiceCharge(id);
  revalidatePath(P);
  go(r === 'ok' ? { ok: 'Factura emitida.', tab: 'facturas' } : { err: 'No se pudo emitir. Mirá el detalle del error en la lista.', tab: 'facturas' });
}

// ——— Panel del negocio: débito automático ———
export async function subscribePlan(fd: FormData) {
  const { biz } = await requireBusiness();
  const email = String(fd.get('email') || '').trim().slice(0, 120);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect('/panel/plan?ok=mail');
  let url = '';
  try { url = await mpSubscribe(biz.id, String(fd.get('plan')), email); } catch { redirect('/panel/plan?ok=mp-error'); }
  redirect(url);
}

export async function cancelSub() {
  const { biz } = await requireBusiness();
  try { await mpCancelSub(biz.id); } catch { redirect('/panel/plan?ok=mp-error'); }
  redirect('/panel/plan?ok=cancelada');
}
