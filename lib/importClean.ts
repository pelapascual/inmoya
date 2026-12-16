// Limpieza de lo importado: textos sin links ni menciones a otros portales, y detección de fotos que vienen de portales
// que les ponen su marca de agua (esas quedan en pausa hasta que la inmobiliaria las cambie, las borre o confirme que no tienen marca).

/** Portales y sitios que no queremos nombrar en los avisos (texto). */
const PORTAL =
  String.raw`(?:zona\s?prop|argen\s?prop|inmo\s?click|inmo\s?up|mercado\s?libre|properati|inmuebles\s?24|olx|trovit|mitula|lamudi|icasas|` +
  String.raw`tokko(?:\s?broker)?|xintel|kiteprop|2\s?clics|(?:facebook\s+)?marketplace|airbnb|booking(?:\.com)?|vrbo|despegar)`;

const PORTAL_WORD = new RegExp(String.raw`\b${PORTAL}\b`, 'i');
const LEAD =
  String.raw`(?:publicad[oa]s?|vist[oa]s?|anunciad[oa]s?|extra[ií]d[oa]s?|tomad[oa]s?|disponibles?|tambi[eé]n|aviso|anuncio|publicaci[oó]n|fuente|` +
  String.raw`ver(?:\s+m[aá]s)?(?:\s+(?:fotos|info|informaci[oó]n|detalles|el aviso))?|m[aá]s\s+(?:fotos|info(?:rmaci[oó]n)?|detalles)|encontr[aá](?:nos|lo|la)?|` +
  String.raw`buscanos|seguinos|consultas|consult[aá](?:nos)?|contacto|escribinos|mail|e-?mail|web|sitio|c[oó]d(?:igo)?\.?|ref(?:erencia)?\.?|id)`;
const LINK = '\u0000';
// Una oración termina en . ! ? seguido de espacio (no en el punto de "$580.000"); lo que viene después de la fuente
// se corta antes de un precio ("$"), para no perderlo.
const S = String.raw`(?:[^.!?\n]|[.!?](?=\S))`;
const CLAUSE = new RegExp(String.raw`${S}*?\b${LEAD}(?![\wáéíóú])${S}*?(?:\b${PORTAL}\b|${LINK})(?:[^.!?\n$]|[.!?](?=\S))*[.!?]?`, 'gi');
const CODE = new RegExp(String.raw`\(?\s*\b(?:c[oó]d(?:igo)?|ref(?:erencia)?|id|aviso)\.?\s*(?:de\s+|en\s+)?${PORTAL}\s*[:#Nnº°.]*\s*[\w-]*\s*\)?`, 'gi');

/**
 * Saca de un texto importado los links, mails, dominios y menciones a la fuente u otro portal
 * ("Publicado en Zonaprop", "Ver más fotos en www...", "Fuente: Argenprop", "Cód. Zonaprop 1234").
 */
export function cleanImportedText(s: string | undefined | null): string | undefined {
  if (!s) return s ?? undefined;
  // Links, mails y dominios se marcan primero, para poder sacar también la frase que los presenta ("Ver más en ...").
  let t = s
    .replace(/\u0000/g, '')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, LINK)
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, LINK)
    .replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|info|inmo|prop|ar|cl|uy|es)(?:\.ar)?(?:\/\S*)?(?=$|[\s,;:)!?]|\.(?:\s|$))/gi, LINK)
    .replace(/^\s*(?:fuente|source|origen)\s*:.*$/gim, ' ')
    .replace(CODE, ' ');
  // Frases que nombran la fuente o traen un link: se va la frase entera (desde el inicio de la oración hasta el punto).
  t = t.replace(CLAUSE, (m) => (PORTAL_WORD.test(m) || m.includes(LINK) ? ' ' : m)).split(LINK).join(' ');
  // Si queda el nombre de un portal suelto, se saca solo el nombre (con su "en"/"de"/"por" adelante).
  t = t.replace(new RegExp(String.raw`(?:\b(?:en|de|por|via|vía)\s+)?\b${PORTAL}\b`, 'gi'), ' ');
  t = t
    .replace(/\(\s*\)|\[\s*\]/g, ' ')
    .replace(/(?:\s*[|·–-]\s*){2,}/g, ' - ')
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/([.,;:!?])(?:\s*[.,;:])+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^[\s.,;:|·–-]+|[\s,;:|·–-]+$/g, '');
  return t || undefined;
}

/** Portales que les estampan su marca de agua a las fotos. Las fotos que bajamos de ahí quedan en pausa. */
const WATERMARK_HOSTS = /(?:^|\.)(?:zonaprop|zonapropcdn|navent|argenprop|inmoclick|inmoup|mercadolibre|mlstatic|properati|inmuebles24|olx|trovit|mitula|lamudi|icasas)\.[a-z.]+$/i;

/** Devuelve el portal (ej. "zonaprop.com.ar") si la foto o la página de donde salió es de un portal con marca de agua. */
export function watermarkSource(photoUrl: string, pageUrl?: string): string | null {
  for (const u of [photoUrl, pageUrl]) {
    if (!u) continue;
    try {
      const h = new URL(u).hostname.replace(/^www\./, '');
      if (WATERMARK_HOSTS.test(h)) return portalName(h);
    } catch {}
  }
  return null;
}

const NAMES: [RegExp, string][] = [
  [/zonaprop|navent/, 'Zonaprop'], [/argenprop/, 'Argenprop'], [/inmoclick/, 'Inmoclick'], [/inmoup/, 'Inmoup'],
  [/mercadolibre|mlstatic/, 'Mercado Libre'], [/properati/, 'Properati'], [/inmuebles24/, 'Inmuebles24'], [/olx/, 'OLX'],
  [/trovit/, 'Trovit'], [/mitula/, 'Mitula'], [/lamudi/, 'Lamudi'], [/icasas/, 'iCasas'],
];
const portalName = (host: string) => NAMES.find(([re]) => re.test(host))?.[1] ?? host;
