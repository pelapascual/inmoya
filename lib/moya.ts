// "Entrenar a Moya" desde el super admin: saludo, palabras que tiene que entender y preguntas frecuentes.
export type MoyaSin = { de: string; a: string };
export type MoyaFaq = { claves: string; resp: string; link?: string };
export type MoyaCfg = { saludo: string; sin: MoyaSin[]; faq: MoyaFaq[] };
export const MOYA_DEFAULT: MoyaCfg = {
  saludo: '',
  sin: [
    { de: 'quincho', a: 'parrilla' },
    { de: 'monoambiente', a: 'depto 1 ambiente' },
    { de: 'palmares', a: 'godoy cruz' },
  ],
  faq: [
    { claves: 'como publico, quiero publicar, publicar mi casa, publicar mi propiedad', resp: 'Para publicar tu propiedad como dueño, tocá acá: cargás fotos, precio y zona, y las consultas te llegan a vos.', link: '/publica-tu-casa' },
    { claves: 'cuanto cuesta publicar, precio publicar, cuanto sale publicar, planes', resp: 'Mirá los planes y precios para publicar acá:', link: '/para-inmobiliarias' },
  ],
};

export const moyaNorm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Cambia las palabras que le enseñaron por lo que significan (sin importar mayúsculas ni tildes). */
export function moyaRewrite(text: string, cfg: MoyaCfg) {
  let t = moyaNorm(text);
  for (const s of cfg.sin) {
    const de = moyaNorm(s.de);
    if (!de || !s.a.trim()) continue;
    t = t.replace(new RegExp(`(^|[^a-z0-9ñ])${esc(de)}(?=$|[^a-z0-9ñ])`, 'g'), `$1${moyaNorm(s.a)}`);
  }
  return t;
}

/** Si el mensaje toca una pregunta frecuente, devuelve la respuesta. */
export function moyaFaq(text: string, cfg: MoyaCfg): MoyaFaq | null {
  const t = moyaNorm(text);
  for (const f of cfg.faq) {
    const keys = f.claves.split(',').map(moyaNorm).filter((k) => k.length > 2);
    if (keys.some((k) => t.includes(k))) return f;
  }
  return null;
}

export function mergeMoya(saved: Partial<MoyaCfg> | null | undefined): MoyaCfg {
  return { saludo: saved?.saludo ?? MOYA_DEFAULT.saludo, sin: saved?.sin ?? MOYA_DEFAULT.sin, faq: saved?.faq ?? MOYA_DEFAULT.faq };
}
