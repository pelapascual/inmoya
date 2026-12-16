// Orientación de la propiedad (hacia dónde da el frente o los ambientes principales). Es opcional: '' = sin dato.

export const ORIENTS = ['Norte', 'Noreste', 'Este', 'Sudeste', 'Sur', 'Sudoeste', 'Oeste', 'Noroeste'] as const;
export type Orient = (typeof ORIENTS)[number];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');

const ALIAS: Record<string, Orient> = {
  n: 'Norte', norte: 'Norte', north: 'Norte',
  s: 'Sur', sur: 'Sur', south: 'Sur',
  e: 'Este', este: 'Este', east: 'Este', oriente: 'Este',
  o: 'Oeste', w: 'Oeste', oeste: 'Oeste', west: 'Oeste', poniente: 'Oeste',
  ne: 'Noreste', noreste: 'Noreste', nordeste: 'Noreste', northeast: 'Noreste',
  no: 'Noroeste', nw: 'Noroeste', noroeste: 'Noroeste', northwest: 'Noroeste',
  se: 'Sudeste', sudeste: 'Sudeste', sureste: 'Sudeste', southeast: 'Sudeste',
  so: 'Sudoeste', sw: 'Sudoeste', sudoeste: 'Sudoeste', suroeste: 'Sudoeste', southwest: 'Sudoeste',
};

/** Lleva cualquier forma de escribirla ("NE", "Sureste", "north-west", "frente norte") a una de las 8. '' si no se entiende. */
export function normOrient(v: unknown): Orient | '' {
  if (v == null) return '';
  const raw = String(v).trim();
  if (!raw) return '';
  const direct = ALIAS[norm(raw)];
  if (direct) return direct;
  // "Frente norte", "orientación: noroeste", "contrafrente sur" -> la palabra más larga que reconozca.
  const words = raw.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z]+/).filter((w) => w.length > 2);
  for (const w of words.sort((a, b) => b.length - a.length)) if (ALIAS[w]) return ALIAS[w];
  return '';
}

/** Busca la orientación en un texto libre de aviso ("orientación norte", "frente al noreste", "da al norte"). */
export function orientFromText(text: string): Orient | '' {
  const t = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const DIR = '(nor(?:este|oeste|deste|te)|su(?:deste|doeste|reste|roeste|r)|este|oeste)';
  // "orientación norte", "orientada al noroeste", "orientación: N"
  const a = t.match(new RegExp(`\\borientad?(?:a|o|cion)\\b\\s*:?\\s*(?:al?\\s+|hacia\\s+(?:el\\s+)?)?${DIR}\\b`));
  if (a) return normOrient(a[1]);
  // "frente al norte", "da al noreste", "mira hacia el oeste" (con "al"/"hacia", para no confundir "frente a este parque")
  const b = t.match(new RegExp(`\\b(?:frente|da|de|mira|mire|mirando|vista)\\s+(?:al|hacia\\s+el)\\s+${DIR}\\b`));
  return b ? normOrient(b[1]) : '';
}
