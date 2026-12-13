'use client';
import { DICT, PATTERNS } from './i18n-dict';

// Traductor del lado del navegador: cambia los textos de la pantalla según el idioma elegido (ES, EN, PT)
// sin recargar ni tocar el servidor. Guarda el original para volver a español al instante.
export type Lang = 'es' | 'en' | 'pt';
export const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: 'es', label: 'ES', name: 'Español' },
  { id: 'en', label: 'EN', name: 'English' },
  { id: 'pt', label: 'PT', name: 'Português' },
];
const ATTRS = ['placeholder', 'aria-label', 'title'];
const SKIP = 'script,style,textarea,code,[translate="no"],.notranslate,[contenteditable="true"]';

let lang: Lang = 'es';
let obs: MutationObserver | null = null;
const texts = new Map<Text, { orig: string; out: string }>();
const attrs = new Map<Element, Record<string, { orig: string; out: string }>>();
let queue = new Set<Node>();
let raf = 0;

export const getLang = (): Lang => lang;
export function savedLang(): Lang {
  try {
    const v = localStorage.getItem('iy_lang');
    return v === 'en' || v === 'pt' ? v : 'es';
  } catch {
    return 'es';
  }
}

function translate(s: string): string | null {
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  const core = m[2];
  if (!core || lang === 'es') return null;
  const i = lang === 'en' ? 0 : 1;
  const hit = DICT[core];
  if (hit) return m[1] + hit[i] + m[3];
  for (const [rx, out] of PATTERNS) if (rx.test(core)) return m[1] + core.replace(rx, out[i]) + m[3];
  return null;
}

const skip = (el: Element | null) => !el || !!el.closest(SKIP);

function doText(n: Text) {
  const cur = n.nodeValue ?? '';
  const rec = texts.get(n);
  if (rec && rec.out === cur) return; // ya es nuestra traducción
  const t = translate(cur);
  if (t === null || t === cur) {
    if (rec) texts.delete(n);
    return;
  }
  if (skip(n.parentElement)) return;
  texts.set(n, { orig: cur, out: t });
  n.nodeValue = t;
}

function doAttrs(el: Element) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (!cur) continue;
    const recs = attrs.get(el) ?? {};
    if (recs[a]?.out === cur) continue;
    const t = translate(cur);
    if (t === null || t === cur) continue;
    recs[a] = { orig: cur, out: t };
    attrs.set(el, recs);
    el.setAttribute(a, t);
  }
}

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return doText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (skip(el)) return;
  doAttrs(el);
  el.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(',')).forEach(doAttrs);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  while ((n = w.nextNode())) doText(n as Text);
}

function flush() {
  raf = 0;
  const q = queue;
  queue = new Set();
  q.forEach((n) => n.isConnected && walk(n));
}

function restore() {
  texts.forEach((r, n) => { if (n.nodeValue === r.out) n.nodeValue = r.orig; });
  texts.clear();
  attrs.forEach((recs, el) => { for (const [a, r] of Object.entries(recs)) if (el.getAttribute(a) === r.out) el.setAttribute(a, r.orig); });
  attrs.clear();
}

export function setLang(l: Lang) {
  lang = l;
  try {
    localStorage.setItem('iy_lang', l);
    document.cookie = `iy_lang=${l};path=/;max-age=31536000;samesite=lax`;
  } catch {}
  document.documentElement.lang = l === 'en' ? 'en' : l === 'pt' ? 'pt-BR' : 'es-AR';
  document.documentElement.dataset.lang = l;
  restore();
  obs?.disconnect();
  obs = null;
  if (l !== 'es') {
    walk(document.body);
    obs = new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'childList') m.addedNodes.forEach((n) => queue.add(n));
        else queue.add(m.target);
      }
      if (!raf) raf = requestAnimationFrame(flush);
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  window.dispatchEvent(new CustomEvent('iy-lang', { detail: l }));
}
