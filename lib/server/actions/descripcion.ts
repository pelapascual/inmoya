'use server';
import Anthropic from '@anthropic-ai/sdk';
import { revalidatePath } from 'next/cache';
import { currentUser, requireAdmin } from '../auth';
import { getSetting, setSetting } from '../db';
import { ZONES } from '@/lib/data';
import { COCHERAS } from '@/lib/cochera';

// "✨ Mejorar descripción" al cargar un aviso.
// Si el super admin cargó una clave de la API de Claude (o hay ANTHROPIC_API_KEY), la reescribe la IA.
// Si no, se arma una versión prolija con reglas (gratis): corrige mayúsculas, abreviaturas y suma los datos cargados.

type IaConf = { key?: string };
const iaKey = () => process.env.ANTHROPIC_API_KEY || getSetting<IaConf>('ia_conf', {}).key || '';
export async function iaActiva() { return !!iaKey(); }

const uses = new Map<number, { day: string; n: number }>();
function allow(uid: number) {
  const day = new Date().toISOString().slice(0, 10);
  const u = uses.get(uid);
  if (!u || u.day !== day) { uses.set(uid, { day, n: 1 }); return true; }
  if (u.n >= 40) return false;
  u.n++;
  return true;
}

const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim().slice(0, 200);
const n = (fd: FormData, k: string) => Number(String(fd.get(k) ?? '').replace(/[^\d]/g, '')) || 0;

function datos(fd: FormData) {
  const zona = ZONES.find((z) => z.id === s(fd, 'zona'))?.name ?? '';
  const op = s(fd, 'op');
  const coch = COCHERAS.find(([k]) => k === s(fd, 'cochera_tipo'))?.[1];
  const feats = ['patio', 'pileta', 'parrilla', 'aire', 'pets', 'priv', 'credito', 'amob'].filter((k) => fd.get('f_' + k) === 'on');
  return { op, tipo: s(fd, 'tipo'), zona, barrio: s(fd, 'barrio'), m2: n(fd, 'm2'), m2t: n(fd, 'm2t'), amb: n(fd, 'amb'), dorms: n(fd, 'dorms'), baths: n(fd, 'baths'),
    coch: coch && coch !== 'Sin cochera' ? coch : '', antig: s(fd, 'antig'), calef: s(fd, 'calef'), orient: s(fd, 'orient'), feats };
}

const FEAT_TXT: Record<string, string> = { patio: 'patio', pileta: 'pileta', parrilla: 'parrilla', aire: 'aire acondicionado', pets: 'acepta mascotas', priv: 'barrio privado', credito: 'apta crédito', amob: 'amoblado' };
const ABREV: [RegExp, string][] = [
  [/\bdptos?\.?(?=[\s.,;:!?]|$)/gi, 'departamento'], [/\bdeptos?\.?(?=[\s.,;:!?]|$)/gi, 'departamento'], [/\bdorms?\.?(?=[\s.,;:!?]|$)/gi, 'dormitorios'], [/\bhab\.?(?=[\s.,;:!?]|$)/gi, 'habitaciones'],
  [/\bambs?\.?(?=[\s.,;:!?]|$)/gi, 'ambientes'], [/\bc\/\s?/gi, 'con '], [/\bs\/\s?/gi, 'sobre '], [/\bmts?2?\.?(?=[\s.,;:!?]|$)/gi, 'm²'], [/\bm2\b/gi, 'm²'], [/\bcoch\.?(?=[\s.,;:!?]|$)/gi, 'cochera'],
  [/\bxq\b/gi, 'porque'], [/\bq\b/gi, 'que'], [/\bpq\b/gi, 'porque'], [/\bc\/u\b/gi, 'cada uno'],
];

/** Versión sin IA: ordena el texto y suma lo que se cargó en el formulario. */
function porReglas(desc: string, d: ReturnType<typeof datos>) {
  let t = desc.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?').replace(/\.{4,}/g, '…');
  // Si está casi todo en mayúsculas, lo pasamos a normal.
  const letras = t.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ]/g, '');
  if (letras.length > 15 && letras.replace(/[^A-ZÁÉÍÓÚÑ]/g, '').length / letras.length > 0.7) t = t.toLowerCase();
  for (const [re, r] of ABREV) t = t.replace(re, r);
  const parrafos = t.split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean).map((p) => {
    p = p.replace(/(^|[.!?…]\s+)([a-záéíóúñ])/g, (_m, a: string, b: string) => a + b.toUpperCase());
    return /[.!?…:)]$/.test(p) ? p : p + '.';
  });
  const tipo = (d.tipo || 'Propiedad').toLowerCase();
  const donde = [d.barrio, d.zona].filter(Boolean).join(', ');
  const verbo = d.op === 'alquiler' ? 'en alquiler' : d.op === 'temporario' ? 'para alquiler temporario' : 'en venta';
  const intro = `${tipo.charAt(0).toUpperCase() + tipo.slice(1)} ${verbo}${donde ? ` en ${donde}` : ''}.`;
  const medidas = [d.m2 ? `${d.m2} m² cubiertos` : '', d.m2t > d.m2 ? `${d.m2t} m² totales` : '', d.amb ? `${d.amb} ambientes` : '',
    d.dorms ? `${d.dorms} ${d.dorms > 1 ? 'dormitorios' : 'dormitorio'}` : '', d.baths ? `${d.baths} ${d.baths > 1 ? 'baños' : 'baño'}` : ''].filter(Boolean);
  const extras = [d.coch.toLowerCase(), ...d.feats.map((k) => FEAT_TXT[k])].filter(Boolean);
  const bloque = [
    medidas.length ? `Tiene ${medidas.join(', ')}.` : '',
    extras.length ? `Cuenta con ${extras.join(', ')}.` : '',
    d.calef && d.calef !== 'Sin calefacción' ? `Calefacción: ${d.calef.toLowerCase()}.` : '',
    d.orient ? `Orientación ${d.orient.toLowerCase()}.` : '',
    d.antig === '0' ? 'A estrenar.' : '',
  ].filter(Boolean).join(' ');
  const yaDice = parrafos.join(' ').toLowerCase();
  const out = [!yaDice.includes(tipo) || parrafos.length === 0 ? intro : '', ...parrafos, bloque && !medidas.every((m) => yaDice.includes(m.toLowerCase())) ? bloque : '',
    /consult|escrib|contact/.test(yaDice) ? '' : 'Consultá desde el botón de contacto para coordinar una visita.'];
  return out.filter(Boolean).join('\n\n').slice(0, 5000);
}

const SYSTEM = `Sos redactor de avisos inmobiliarios en Argentina. Reescribís la descripción de una propiedad en español rioplatense (vos), clara, cálida y concreta.
Reglas:
- No inventes nada: usá solo lo que dice el texto original y los datos cargados. Si un dato no está, no lo menciones.
- No pongas precio, teléfono, mail ni dirección exacta. No prometas cosas legales ni "sin comisión".
- Entre 80 y 180 palabras, en 2 o 3 párrafos cortos. Sin títulos, sin emojis, sin markdown, sin listas con viñetas.
- Empezá por lo más atractivo. Terminá invitando a consultar.
- Devolvé solo el texto de la descripción, nada más.`;

export async function mejorarDescripcion(fd: FormData): Promise<{ text?: string; via?: 'ia' | 'reglas'; error?: string }> {
  const u = await currentUser();
  if (!u) return { error: 'Entrá con tu cuenta para usar esto.' };
  const desc = String(fd.get('description') ?? '').slice(0, 5000);
  const d = datos(fd);
  if (desc.trim().length < 3 && !d.m2 && !d.dorms) return { error: 'Escribí algo o cargá las medidas primero.' };
  if (!allow(u.id)) return { error: 'Llegaste al límite de hoy. Probá mañana.' };
  const key = iaKey();
  if (!key) return { text: porReglas(desc, d), via: 'reglas' };
  try {
    const client = new Anthropic({ apiKey: key, timeout: 40_000, maxRetries: 1 });
    const r = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      messages: [{ role: 'user', content: `Datos cargados:\n${JSON.stringify(d)}\n\nDescripción original:\n<<<\n${desc || '(vacía)'}\n>>>` }],
    });
    if (r.stop_reason === 'refusal') return { text: porReglas(desc, d), via: 'reglas' };
    const text = r.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('').trim();
    if (!text) return { text: porReglas(desc, d), via: 'reglas' };
    return { text: text.slice(0, 5000), via: 'ia' };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) console.error('[ia] clave inválida');
    else console.error('[ia]', e instanceof Error ? e.message : e);
    return { text: porReglas(desc, d), via: 'reglas' };
  }
}

/** Super admin: guardar o borrar la clave de la API de Claude (nunca se muestra de vuelta). */
export async function saveIaKey(fd: FormData) {
  await requireAdmin();
  const k = String(fd.get('key') ?? '').trim();
  if (fd.get('borrar')) setSetting('ia_conf', {});
  else if (/^sk-ant-[\w-]{20,}$/.test(k)) setSetting('ia_conf', { key: k });
  revalidatePath('/admin/moya');
}
