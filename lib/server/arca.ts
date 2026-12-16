import 'server-only';
import crypto from 'node:crypto';
import forge from 'node-forge';
import { db, now, getSetting, setSetting } from './db';
import { arcaConf, saveArcaConf, type ArcaConf } from './payconf';
import { SITE, sendLater } from './mail';
import { money, type Charge } from './billing';

// Factura electrónica ARCA (ex AFIP), web services WSAA (login) + WSFEv1 (facturas).
// Monotributo → Factura C (tipo 11). Responsable inscripto → Factura B (6) o A (1) según el cliente.
// Queda APAGADA hasta que Pela cargue CUIT, punto de venta y certificado y prenda el interruptor.

const URLS = {
  wsaa: { prod: 'https://wsaa.afip.gov.ar/ws/services/LoginCms', homo: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms' },
  wsfe: { prod: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx', homo: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx' },
};
const env = (c: ArcaConf) => (c.prod ? 'prod' : 'homo');

export const COND_IVA: Record<number, string> = {
  5: 'Consumidor final', 6: 'Responsable monotributo', 1: 'IVA responsable inscripto', 4: 'IVA sujeto exento', 13: 'Monotributista social',
};
export const TIPO_CBTE: Record<number, string> = { 1: 'Factura A', 6: 'Factura B', 11: 'Factura C' };

export const arcaReady = (c = arcaConf()) => !!(c.cuit && c.pv && c.key && c.crt && c.razon);
export const arcaOn = () => { const c = arcaConf(); return c.on && arcaReady(c); };

// ——— Clave y pedido de certificado (CSR) ———

/** Genera la clave privada (queda en el servidor) y el pedido de certificado para subir a ARCA. */
export function generateCsr(c: ArcaConf) {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const key = forge.pki.privateKeyFromPem(privateKey);
  const pub = forge.pki.setRsaPublicKey(key.n, key.e);
  const csr = forge.pki.createCertificationRequest();
  csr.publicKey = pub;
  csr.setSubject([
    { name: 'countryName', value: 'AR' },
    { name: 'organizationName', value: (c.razon || 'inmoya').slice(0, 60) },
    { name: 'commonName', value: (c.alias || 'inmoya').replace(/[^a-z0-9]/gi, '').slice(0, 30) || 'inmoya' },
    { name: 'serialNumber', value: `CUIT ${c.cuit.replace(/\D/g, '')}` },
  ]);
  csr.sign(key, forge.md.sha256.create());
  return { key: forge.pki.privateKeyToPem(key), csr: forge.pki.certificationRequestToPem(csr) };
}

/** Revisa que el certificado que bajó de ARCA corresponda a la clave guardada. */
export function checkCert(crtPem: string, keyPem: string) {
  const cert = forge.pki.certificateFromPem(crtPem);
  const key = forge.pki.privateKeyFromPem(keyPem) as forge.pki.rsa.PrivateKey;
  const pub = cert.publicKey as forge.pki.rsa.PublicKey;
  if (pub.n.compareTo(key.n) !== 0) throw new Error('Ese certificado no corresponde a la clave que generó inmoya. Volvé a generar el pedido y subilo de nuevo en ARCA.');
  const vto = cert.validity.notAfter;
  const sub = cert.subject.getField('serialNumber')?.value ?? '';
  return { vto, sub: String(sub) };
}

// ——— WSAA: ticket de acceso (dura 12 horas; se guarda para no pedir uno nuevo cada vez) ———

type TA = { token: string; sign: string; exp: number; env: string; cuit: string };

function signTra(tra: string, c: ArcaConf) {
  const cert = forge.pki.certificateFromPem(c.crt);
  const key = forge.pki.privateKeyFromPem(c.key);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(tra, 'utf8');
  p7.addCertificate(cert);
  p7.addSigner({
    key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() as unknown as string },
    ],
  });
  p7.sign();
  return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}

const xmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml: string, t: string) => xml.match(new RegExp(`<(?:\\w+:)?${t}[^>]*>([\\s\\S]*?)</(?:\\w+:)?${t}>`))?.[1]?.trim() ?? '';

async function soap(url: string, action: string, body: string) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'text/xml; charset=utf-8', SOAPAction: action },
    body: `<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${body}</soap:Body></soap:Envelope>`,
    signal: AbortSignal.timeout(30000),
  });
  const t = await r.text();
  const fault = tag(t, 'faultstring');
  if (fault) throw new Error(`ARCA: ${unesc(fault)}`);
  if (!r.ok) throw new Error(`ARCA respondió ${r.status}`);
  return t;
}

async function ticket(c: ArcaConf): Promise<TA> {
  const saved = getSetting<TA | null>('arca_ta', null);
  if (saved && saved.env === env(c) && saved.cuit === c.cuit && saved.exp - 10 * 60e3 > Date.now()) return saved;
  const d = new Date();
  const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, '-00:00').replace('Z', '-00:00');
  const tra = `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(d.getTime() / 1000)}</uniqueId><generationTime>${iso(d.getTime() - 10 * 60e3)}</generationTime><expirationTime>${iso(d.getTime() + 10 * 60e3)}</expirationTime></header><service>wsfe</service></loginTicketRequest>`;
  const cms = signTra(tra, c);
  const res = await soap(process.env.ARCA_WSAA_URL || URLS.wsaa[env(c)], '', `<loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"><in0>${cms}</in0></loginCms>`);
  const ta = unesc(tag(res, 'loginCmsReturn'));
  const out: TA = { token: tag(ta, 'token'), sign: tag(ta, 'sign'), exp: Date.parse(tag(ta, 'expirationTime')) || Date.now() + 11 * 3600e3, env: env(c), cuit: c.cuit };
  if (!out.token) throw new Error('ARCA no devolvió el ticket de acceso.');
  setSetting('arca_ta', out);
  return out;
}

const FE = 'http://ar.gov.afip.dif.FEV1/';
async function wsfe(c: ArcaConf, method: string, inner: string, auth = true) {
  const cuit = c.cuit.replace(/\D/g, '');
  const a = auth ? await ticket(c) : null;
  const authXml = a ? `<Auth><Token>${a.token}</Token><Sign>${a.sign}</Sign><Cuit>${cuit}</Cuit></Auth>` : '';
  const res = await soap(process.env.ARCA_WSFE_URL || URLS.wsfe[env(c)], FE + method, `<${method} xmlns="${FE}">${authXml}${inner}</${method}>`);
  const errs = [...res.matchAll(/<Err>\s*<Code>(\d+)<\/Code>\s*<Msg>([\s\S]*?)<\/Msg>\s*<\/Err>/g)].map((m) => `${m[1]}: ${unesc(m[2])}`);
  return { res, errs };
}

/** Prueba de conexión: servidores de ARCA, login con el certificado y último número del punto de venta. No emite nada. */
export async function arcaTest() {
  const c = arcaConf();
  if (!arcaReady(c)) throw new Error('Faltan datos: CUIT, razón social, punto de venta y certificado.');
  const dummy = await wsfe(c, 'FEDummy', '', false);
  const ok = tag(dummy.res, 'AppServer') === 'OK';
  const last = await lastNumber(c, tipoFor(c));
  return `Servidores de ARCA: ${ok ? 'OK' : 'con problemas'} · Login con el certificado: OK · Último comprobante (${TIPO_CBTE[tipoFor(c)]}, punto de venta ${c.pv}): ${last}`;
}

async function lastNumber(c: ArcaConf, tipo: number) {
  const { res, errs } = await wsfe(c, 'FECompUltimoAutorizado', `<PtoVta>${c.pv}</PtoVta><CbteTipo>${tipo}</CbteTipo>`);
  if (errs.length) throw new Error(errs.join(' · '));
  return Number(tag(res, 'CbteNro')) || 0;
}

const tipoFor = (c: ArcaConf, receptorRI = false) => (c.cond === 'monotributo' ? 11 : receptorRI ? 1 : 6);
const ymd = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).replace(/-/g, '');

// ——— Emisión ———

type Biz = { id: number; name: string; cuit: string | null; settings: string; email: string | null; owner: string };

/** Crea la factura pendiente del cobro y la emite en segundo plano (si la facturación está prendida). */
export function issueInvoiceLater(chargeId: number) {
  if (!arcaOn()) return;
  queueInvoice(chargeId);
  void issueInvoice(chargeId).catch(() => {});
}

function queueInvoice(chargeId: number) {
  const c = db().prepare('SELECT * FROM charges WHERE id = ?').get(chargeId) as Charge | undefined;
  if (!c || c.status !== 'pagado' || !c.amount) return;
  const conf = arcaConf();
  const b = db().prepare('SELECT b.id, b.name, b.cuit, b.settings, b.email, u.email owner FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = ?').get(c.business_id) as Biz | undefined;
  if (!b) return;
  const s = (() => { try { return JSON.parse(b.settings || '{}') as { iva_cond?: number }; } catch { return {}; } })();
  const cuit = (b.cuit ?? '').replace(/\D/g, '');
  const hasCuit = cuit.length === 11;
  const cond = Number(s.iva_cond) || 5;
  const tipo = tipoFor(conf, hasCuit && cond === 1);
  db().prepare(
    `INSERT INTO invoices (charge_id, business_id, tipo, pv, total, doc_tipo, doc_nro, cond, concept, token, prod, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(charge_id) DO NOTHING`,
  ).run(c.id, b.id, tipo, conf.pv, c.amount, hasCuit ? 80 : 99, hasCuit ? cuit : '0', cond, c.concept, crypto.randomBytes(12).toString('hex'), conf.prod ? 1 : 0, now());
}

let busy = Promise.resolve();
/** Emite la factura (de a una por vez, para que los números salgan en orden). */
export function issueInvoice(chargeId: number) {
  const run = busy.then(() => doIssue(chargeId));
  busy = run.then(() => {}, () => {});
  return run;
}

async function doIssue(chargeId: number) {
  const inv = db().prepare('SELECT * FROM invoices WHERE charge_id = ?').get(chargeId) as Invoice | undefined;
  if (!inv || inv.status === 'ok') return inv?.status ?? 'sin factura';
  const c = arcaConf();
  if (!arcaReady(c)) return 'falta configurar';
  try {
    const n = (await lastNumber(c, inv.tipo)) + 1;
    const today = new Date();
    const f = ymd(today);
    const first = ymd(new Date(today.getFullYear(), today.getMonth(), 1));
    const total = inv.total.toFixed(2);
    const iva = inv.tipo === 11 ? '' : (() => { const neto = inv.total / 1.21; return `<Iva><AlicIva><Id>5</Id><BaseImp>${neto.toFixed(2)}</BaseImp><Importe>${(inv.total - neto).toFixed(2)}</Importe></AlicIva></Iva>`; })();
    const neto = inv.tipo === 11 ? total : (inv.total / 1.21).toFixed(2);
    const impIva = inv.tipo === 11 ? '0' : (inv.total - inv.total / 1.21).toFixed(2);
    const det = `<FeCAEReq><FeCabReq><CantReg>1</CantReg><PtoVta>${inv.pv}</PtoVta><CbteTipo>${inv.tipo}</CbteTipo></FeCabReq><FeDetReq><FECAEDetRequest>
<Concepto>2</Concepto><DocTipo>${inv.doc_tipo}</DocTipo><DocNro>${inv.doc_nro}</DocNro><CbteDesde>${n}</CbteDesde><CbteHasta>${n}</CbteHasta><CbteFch>${f}</CbteFch>
<ImpTotal>${total}</ImpTotal><ImpTotConc>0</ImpTotConc><ImpNeto>${neto}</ImpNeto><ImpOpEx>0</ImpOpEx><ImpTrib>0</ImpTrib><ImpIVA>${impIva}</ImpIVA>
<FchServDesde>${first}</FchServDesde><FchServHasta>${f}</FchServHasta><FchVtoPago>${f}</FchVtoPago><MonId>PES</MonId><MonCotiz>1</MonCotiz>
<CondicionIVAReceptorId>${inv.cond}</CondicionIVAReceptorId>${iva}</FECAEDetRequest></FeDetReq></FeCAEReq>`;
    const { res, errs } = await wsfe(c, 'FECAESolicitar', det.replace(/\n/g, ''));
    const cae = tag(res, 'CAE');
    const result = tag(res, 'Resultado');
    const obs = [...res.matchAll(/<Obs>\s*<Code>(\d+)<\/Code>\s*<Msg>([\s\S]*?)<\/Msg>\s*<\/Obs>/g)].map((m) => `${m[1]}: ${unesc(m[2])}`);
    if (result !== 'A' || !cae) throw new Error([...errs, ...obs].join(' · ') || 'ARCA rechazó la factura.');
    db().prepare("UPDATE invoices SET status = 'ok', numero = ?, cae = ?, cae_vto = ?, fecha = ?, error = NULL, issued_at = ?, tries = tries + 1 WHERE id = ?")
      .run(n, cae, tag(res, 'CAEFchVto'), f, now(), inv.id);
    mailInvoice(inv.id);
    return 'ok';
  } catch (e) {
    db().prepare("UPDATE invoices SET status = 'error', error = ?, tries = tries + 1 WHERE id = ?").run(String((e as Error).message).slice(0, 400), inv.id);
    return 'error';
  }
}

/** Tarea diaria: reintenta las que fallaron (por ejemplo, si ARCA estaba caído). */
export async function retryInvoices() {
  if (!arcaOn()) return 'apagada';
  const rows = db().prepare("SELECT charge_id FROM invoices WHERE status IN ('pendiente','error') AND tries < 6 ORDER BY id LIMIT 30").all() as { charge_id: number }[];
  let ok = 0;
  for (const r of rows) if ((await issueInvoice(r.charge_id)) === 'ok') ok++;
  return `${ok} de ${rows.length}`;
}

/** Factura a mano un cobro pagado (por ejemplo, uno anterior a prender la facturación). */
export async function invoiceCharge(chargeId: number) {
  queueInvoice(chargeId);
  return issueInvoice(chargeId);
}

export type Invoice = {
  id: number; charge_id: number; business_id: number; tipo: number; pv: number; numero: number | null; cae: string | null; cae_vto: string | null;
  total: number; doc_tipo: number; doc_nro: string; cond: number; fecha: string | null; concept: string; status: string; error: string | null;
  tries: number; token: string; prod: number; created_at: number; issued_at: number | null;
};

export const invoiceNumber = (i: Pick<Invoice, 'pv' | 'numero'>) => `${String(i.pv).padStart(5, '0')}-${String(i.numero ?? 0).padStart(8, '0')}`;
export const invoiceUrl = (i: Pick<Invoice, 'id' | 'token'>) => `${SITE()}/factura/${i.id}?t=${i.token}`;

/** Link del código QR que exige ARCA en cada factura. */
export function arcaQrUrl(i: Invoice, cuit: string) {
  const f = i.fecha ?? '';
  const data = {
    ver: 1, fecha: `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}`, cuit: Number(cuit.replace(/\D/g, '')), ptoVta: i.pv, tipoCmp: i.tipo, nroCmp: i.numero,
    importe: i.total, moneda: 'PES', ctz: 1, tipoDocRec: i.doc_tipo, nroDocRec: Number(i.doc_nro), tipoCodAut: 'E', codAut: Number(i.cae),
  };
  return `https://www.afip.gob.ar/fe/qr/?p=${Buffer.from(JSON.stringify(data)).toString('base64')}`;
}

function mailInvoice(invoiceId: number) {
  const i = db().prepare('SELECT * FROM invoices WHERE id = ?').get(invoiceId) as Invoice | undefined;
  if (!i || i.status !== 'ok') return;
  const b = db().prepare('SELECT b.name, b.email, u.email owner FROM businesses b JOIN users u ON u.id = b.owner_id WHERE b.id = ?').get(i.business_id) as { name: string; email: string | null; owner: string } | undefined;
  if (!b) return;
  sendLater(b.email || b.owner, `Tu factura de inmoya ${invoiceNumber(i)}`, {
    title: 'Tu factura',
    intro: `${TIPO_CBTE[i.tipo]} ${invoiceNumber(i)}\n${i.concept}\nTotal: ${money(i.total)}\n\nLa podés ver, imprimir o guardar en PDF desde el botón.`,
    button: { label: 'Ver factura', url: invoiceUrl(i) },
    audience: 'negocio',
  }, 'factura', String(i.id));
}

export { saveArcaConf };
