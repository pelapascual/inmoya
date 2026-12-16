'use client';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { ZONES, DOLAR, conv, fmtC, native, propById, propSlug, zoneName } from '@/lib/data';
import { useLive } from '@/lib/live';
import { OP_TXT } from '@/lib/temporario';
import { loadRealSpots } from '@/lib/places-client';
import { Filters, filtersFromParams, filtersToQuery, freshFilters, parseNatural, search, type Extra } from '@/lib/search';
import { ZONE_ART } from '@/lib/zone-art';
import { ZoneArt } from '../ZoneArt';
import { track } from '@/lib/track';
import { Mic } from './Mic';
import { moyaFaq, moyaRewrite, type MoyaCfg } from '@/lib/moya';
import { attrsLine, tipoDef } from '@/lib/tipos';

type Msg = { from: 'bot' | 'me'; text: string; ids?: number[]; link?: string };
const STEPS = ['op', 'tipo', 'dorm', 'zona', 'precio', 'extras', 'done'] as const;
type Opt = [string, Partial<Filters> & { x?: Extra; done?: boolean; restart?: boolean; close?: boolean; btc?: boolean; owner?: 'venta' | 'alquiler' | 'temporario' }];

function question(step: number, f: Filters) {
  switch (STEPS[step]) {
    case 'op': return OP_Q;
    case 'tipo': return '¿Qué tipo de propiedad buscás?';
    case 'dorm': return '¿Cuántos dormitorios necesitás como mínimo?';
    case 'zona': return '¿En qué zona te gustaría vivir? Si no sabés, te ayudo con Buscá tu casa.';
    case 'precio': return '¿Hasta cuánto querés gastar' + (f.op === 'venta' ? '?' : ' por mes?');
    case 'extras': return '¿Necesitás algo más? Elegí lo que quieras y tocá Listo.';
    default: return '';
  }
}

function options(step: number, f: Filters): Opt[] {
  switch (STEPS[step]) {
    case 'op': return [['Comprar', { op: 'venta' }], ['Alquilar', { op: 'alquiler' }], ['Temporario', { op: 'temporario' }], ['Vender', { owner: 'venta' }], ['Poner en alquiler', { owner: 'alquiler' }], ['Poner en temporario', { owner: 'temporario' }]];
    case 'tipo': return [['Casa', { tipo: 'Casa' }], ['Departamento', { tipo: 'Depto' }], ['PH', { tipo: 'PH' }], ['Fin de semana', { tipo: 'Quinta' }], ['Terreno', { tipo: 'Terreno' }], ['Finca', { tipo: 'Finca' }], ['Campo', { tipo: 'Estancia' }], ['Bodega', { tipo: 'Bodega' }], ['Local', { tipo: 'Local' }], ['Oficina', { tipo: 'Oficina' }], ['Consultorio', { tipo: 'Consultorio' }], ['Fondo de comercio', { tipo: 'Fondo' }], ['Galpón', { tipo: 'Galpon' }], ['Fábrica', { tipo: 'Industria' }], ['Hangar', { tipo: 'Hangar' }], ['Hotel o cabañas', { tipo: 'Hotel' }], ['Edificio', { tipo: 'Edificio' }], ['Cochera', { tipo: 'Cochera' }], ['Me da igual', { tipo: 'all' }]];
    case 'dorm': return [['1', { dorm: 1 }], ['2', { dorm: 2 }], ['3', { dorm: 3 }], ['4 o más', { dorm: 4 }]];
    case 'zona': return [...ZONES.map((z): Opt => [z.name, { zonas: [z.id] }]), ['Me da igual', { zonas: [] }], ['No sé, ayudame', { btc: true }]];
    case 'precio': {
      const usd = f.cur === 'USD';
      const xs = f.op === 'venta' ? (usd ? [100000, 150000, 200000, 300000] : [145e6, 220e6, 290e6]) : usd ? [450, 650, 900] : [600000, 900000, 1200000, 1800000];
      return [...xs.map((v): Opt => ['Hasta ' + fmtC(v, f.cur), { pmax: v, pmin: null }]), ['Sin límite', { pmax: null, pmin: null }]];
    }
    case 'extras': return [['Cochera', { x: 'cochera' }], ['Patio', { x: 'patio' }], ['Pileta', { x: 'pileta' }], ['Mascotas', { x: 'pets' }], ['Apto crédito', { x: 'credito' }], ['Listo', { done: true }]];
    default: return [['Empezar de nuevo', { restart: true }], ['Cerrar y ver el listado', { close: true }]];
  }
}

// Igual que en la portada: los que buscan siguen con preguntas; los dueños van a publicar.
const OP_Q = '¿Qué querés hacer: comprar, alquilar, un temporario, vender o poner en alquiler (por mes o temporario)?';
const HELLO: Msg = { from: 'bot', text: '¡Hola! Soy Moya. Te ayudo a buscar entre todas las propiedades del sitio o a publicar la tuya.\nTambién podés escribirme, tipo "casa 3 dorm en Godoy Cruz hasta 150 mil dólares".\n' + OP_Q };
// "Quiero vender mi casa", "alquilo mi depto", "publicar mi propiedad"...
const OWNER_RX = /\b(vend(o|er|é|emos)|tasar|publicar|poner(la|lo)? en alquiler|alquil(o|ar|ás|é) (mi|nuestr[oa])|mi (casa|depto|departamento|propiedad|terreno|ph|local) en (venta|alquiler))\b/i;
const ownerOp = (t: string): 'venta' | 'alquiler' | 'temporario' => (/vend|tasar|en venta/i.test(t) ? 'venta' : /temporari|por (d[ií]a|noche)|airbnb/i.test(t) ? 'temporario' : /alquil/i.test(t) ? 'alquiler' : 'venta');

export default function YaPanel({ open, onClose, ask }: { open: boolean; onClose: () => void; ask: { text: string; n: number } | null }) {
  useLive();
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [f, setF] = useState<Filters>(() => (path === '/buscar' ? filtersFromParams(sp) : freshFilters()));
  const [step, setStep] = useState(0);
  const [msgs, setMsgs] = useState<Msg[]>([HELLO]);
  const moya = useRef<MoyaCfg | null>(null);
  useEffect(() => {
    fetch('/api/moya').then((r) => (r.ok ? r.json() : null)).then((c: MoyaCfg | null) => {
      if (!c) return;
      moya.current = c;
      if (c.saludo) setMsgs((xs) => (xs.length === 1 && xs[0] === HELLO ? [{ ...HELLO, text: c.saludo + '\n' + OP_Q }] : xs));
    }).catch(() => {});
  }, []);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing]);
  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus({ preventScroll: true }), 300);
  }, [open]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const apply = (next: Filters, navigate = false) => {
    setF(next);
    // En el buscador, el listado se filtra en vivo detrás del chat. Desde otra página, Moya te lleva al listado.
    if (path === '/buscar') router.replace('/buscar' + filtersToQuery(next), { scroll: false });
    else if (navigate) router.push('/buscar' + filtersToQuery(next));
  };

  const botSay = (m: Msg) => {
    setTyping(true);
    setTimeout(() => {
      setTyping(false);
      setMsgs((xs) => [...xs, m]);
    }, 450 + Math.min(600, m.text.length * 6));
  };

  const results = (next: Filters, intro: string): Msg => {
    const list = search({ ...next, sort: 'asc' });
    return {
      from: 'bot',
      text: (intro ? intro + '\n' : '') + (list.length ? `Encontré ${list.length} ${list.length === 1 ? 'propiedad' : 'propiedades'}. Estas son las más baratas:` : 'No encontré nada con eso. Probá sacar algún filtro o subir el presupuesto.'),
      ids: list.slice(0, 3).map((p) => p.id),
    };
  };

  const pick = (label: string, patch: Opt[1]) => {
    track('ya_option', { label, step: STEPS[step] });
    if (patch.restart) {
      setMsgs([{ from: 'bot', text: '¡Arranquemos de nuevo! ' + OP_Q }]);
      setStep(0);
      apply(freshFilters());
      return;
    }
    if (patch.close) {
      onClose();
      if (path !== '/buscar') router.push('/buscar' + filtersToQuery(f));
      return;
    }
    if (patch.owner) {
      setMsgs((xs) => [...xs, { from: 'me', text: label }]);
      toOwner(patch.owner);
      return;
    }
    if (patch.btc) {
      setMsgs((xs) => [...xs, { from: 'me', text: label }]);
      botSay({ from: 'bot', text: 'Dale. En Buscá tu casa me contás dónde laburás, qué deporte hacés y por dónde te movés, y te ordeno las zonas por match. Te llevo.' });
      setTimeout(() => router.push('/busca-tu-casa'), 1400);
      return;
    }
    let next: Filters = { ...f };
    if (patch.op) next = { ...freshFilters(patch.op), extras: [] };
    else if (patch.x) next.extras = next.extras.includes(patch.x) ? next.extras : [...next.extras, patch.x];
    else if (!patch.done) {
      const { x, done, restart, close, btc, owner, ...rest } = patch;
      next = { ...next, ...rest, barrio: rest.zonas ? '' : next.barrio };
    }
    setMsgs((xs) => [...xs, { from: 'me', text: label }]);
    apply(next);
    if (patch.x) {
      botSay({ from: 'bot', text: `Anotado. Van ${search(next).length} opciones. ¿Algo más?` });
      return;
    }
    let s = Math.min(STEPS.length - 1, step + 1);
    if (STEPS[s] === 'dorm' && next.tipo !== 'all' && !tipoDef(next.tipo).rooms) s++;
    setStep(s);
    if (STEPS[s] === 'done') botSay(results(next, ''));
    else botSay({ from: 'bot', text: `Van ${search(next).length} opciones. ${question(s, next)}` });
  };

  const toOwner = (op: 'venta' | 'alquiler' | 'temporario') => {
    track('ya_owner', { op });
    botSay({
      from: 'bot',
      text: (op === 'venta' ? '¡Buenísimo, vendamos tu propiedad!' : op === 'temporario' ? '¡Buenísimo, pongamos tu propiedad como alquiler temporario!' : '¡Buenísimo, pongamos tu propiedad en alquiler!') +
        '\nPublicás como dueño directo: creás tu cuenta en un minuto, cargás fotos y datos, y las consultas te llegan a vos. Te llevo.',
    });
    setStep(STEPS.length - 1);
    setTimeout(() => {
      onClose();
      router.push(`/sumate?tipo=particular&op=${op}`);
    }, 2600);
  };

  const send = (raw?: string) => {
    const text = (raw ?? draft).trim();
    if (!text) return;
    if (raw === undefined) setDraft('');
    setMsgs((xs) => [...xs, { from: 'me', text }]);
    if (OWNER_RX.test(text)) {
      toOwner(ownerOp(text));
      return;
    }
    // Lo que le enseñaron desde el super admin: preguntas frecuentes y palabras nuevas.
    const faq = moya.current ? moyaFaq(text, moya.current) : null;
    if (faq) {
      track('ya_faq', { name: faq.claves.split(',')[0].trim() });
      botSay({ from: 'bot', text: faq.resp, link: faq.link });
      return;
    }
    const { next, got } = parseNatural(moya.current ? moyaRewrite(text, moya.current) : text, f);
    track('ya_text', { text, understood: got });
    if (!got.length) {
      track('ya_miss', { text });
      botSay({ from: 'bot', text: 'No te entendí del todo. Probá con algo como "depto 2 dorm en Ciudad hasta 900 mil pesos", o usá los botones.' });
      return;
    }
    apply(next, true);
    // Si pidió "cerca de...", primero baja los lugares reales para contar bien.
    if (next.near.length) loadRealSpots().then(() => reply(next, got));
    else reply(next, got);
  };

  const reply = (next: Filters, got: string[]) => {
    // Si faltan datos, Moya sigue preguntando; si no, muestra resultados.
    const missing = STEPS.findIndex((k) => (k === 'tipo' && next.tipo === 'all') || (k === 'zona' && !next.zonas.length) || (k === 'precio' && next.pmax == null));
    const n = search(next).length;
    if (missing > 0 && n > 3) {
      setStep(missing);
      botSay({ from: 'bot', text: `Entendí: ${got.join(' · ')}. Ya te filtré ${n} opciones en el listado.\n${question(missing, next)}` });
    } else {
      setStep(STEPS.length - 1);
      botSay(results(next, 'Entendí: ' + got.join(' · ') + '.'));
    }
  };

  const lastAsk = useRef(0);
  useEffect(() => {
    if (ask && ask.n !== lastAsk.current) {
      lastAsk.current = ask.n;
      send(ask.text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  if (!open) return null;
  const opts = typing ? [] : options(step, f);
  return (
    <section className="ya" aria-label="Asistente Moya" role="dialog">
      <div className="ya-head">
        <span className="ya-av">moya</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700 }}>Moya, tu asistente</div>
          <div style={{ fontSize: 12, color: 'var(--soft)' }}>{path === '/buscar' ? 'Filtra el listado mientras charlamos' : 'Busca entre todas las propiedades del sitio'}</div>
        </div>
        <button onClick={() => pick('Empezar de nuevo', { restart: true })} style={{ minHeight: 34, padding: '0 10px', borderRadius: 8, border: '1px solid #322E6B', background: 'transparent', color: '#fff', fontSize: 12 }}>
          Reiniciar
        </button>
        <button onClick={onClose} aria-label="Cerrar asistente" style={{ width: 36, height: 36, borderRadius: 8, border: 'none', background: 'transparent', color: '#fff', fontSize: 22 }}>
          ×
        </button>
      </div>
      <div className="ya-log" ref={log} aria-live="polite">
        <p className="ya-ai-note">Soy un asistente automático y puedo equivocarme. Mis sugerencias no son asesoramiento; confirmá todo con el anunciante.</p>
        {msgs.map((m, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <div className={'bub ' + (m.from === 'bot' ? 'bot' : 'me')}>{m.text}{m.link && <> <Link href={m.link} onClick={onClose} className="ya-faq-link">Ver más →</Link></>}</div>
            {m.ids?.map((id, j) => {
              const p = propById(id)!;
              const cur = f.cur;
              return (
                <Link key={id} href={`/propiedad/${propSlug(p)}`} className="ya-item" style={{ animationDelay: `${j * 90}ms` }} onClick={() => track('ya_result', undefined, id)}>
                  <span style={{ width: 52, height: 44, borderRadius: 10, background: ZONE_ART[p.zona].bg, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
                    <ZoneArt id={p.zona} />
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column' }}>
                    <strong style={{ fontSize: 14 }}>{fmtC(conv(p.price, native(p), cur, DOLAR), cur)}{OP_TXT[p.op].per}</strong>
                    <span className="small">{tipoDef(p.tipo).short} · {tipoDef(p.tipo).rooms ? `${p.dorms} dorm.` : attrsLine(p.tipo, p.attrs)[0] ?? `${(p.m2 || p.m2t).toLocaleString('es-AR')} m²`} · {p.barrio}, {zoneName(p.zona)}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
        {typing && (
          <div className="bub bot typing" aria-label="Moya está escribiendo">
            <i /><i /><i />
          </div>
        )}
      </div>
      <div className="ya-opts">
        {opts.map(([label, patch], i) => (
          <button key={label} style={{ animationDelay: `${i * 35}ms` }} onClick={() => pick(label, patch)}>
            {label}
          </button>
        ))}
      </div>
      <form className="row" style={{ padding: '10px 12px 12px', gap: 8, flexWrap: 'nowrap' }} onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label htmlFor="ya-in" className="sr-only">Escribile a Moya</label>
        <input ref={input} id="ya-in" className="input" style={{ flex: 1, minWidth: 0, borderRadius: 12 }} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ej: casa con pileta en Chacras" autoComplete="off" />
        <Mic
          onText={(t, final) => (final ? (setDraft(''), send(t)) : setDraft(t))}
          onFail={(why) => botSay({ from: 'bot', text: why })}
        />
        <button className="btn btn-primary" type="submit">Enviar</button>
      </form>
    </section>
  );
}

