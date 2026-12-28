'use client';
import { fitsPeople } from '@/lib/capacity';
import { tipoDef } from '@/lib/tipos';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Seg } from '../Seg';
import { ZoneShapes } from '../ZoneArt';
import { FavButton } from '../PropertyCard';
import { allProps, m2Compare, ZONES, fmtC, propSlug, zoneById } from '@/lib/data';
import { useLive } from '@/lib/live';
import { ZONE_ART } from '@/lib/zone-art';
import { track } from '@/lib/track';
import { BannerSlot } from '../ads/Banner';
import type { Op, Prop, ZoneId } from '@/lib/types';
import { LINES, MODES, NEAR, hasReal, km, lineKm, linesNear, modeShort, spotsOf, type Mode, type ModeId, type Pt, type Spot } from '@/lib/btc-config';
import { useRealSpots } from '@/lib/places-client';
import { askWatch } from '@/lib/watch-client';

const WORKS = [
  { id: 'centro', name: 'Microcentro', x: 310, y: 160 },
  { id: 'palmares', name: 'Palmares', x: 245, y: 300 },
  { id: 'pil', name: 'Parque Ind. Luján', x: 375, y: 405 },
  { id: 'merc', name: 'Guaymallén Este', x: 495, y: 160 },
  { id: 'remoto', name: 'Remoto', x: null, y: null },
] as const;
type WorkId = (typeof WORKS)[number]['id'];

const SPORTS: Record<string, { name: string; spots: { n: string; x: number; y: number }[] }> = {
  running: { name: 'Running', spots: [{ n: 'Parque San Martín', x: 220, y: 170 }, { n: 'Ciclovía Chacras', x: 195, y: 320 }] },
  padel: { name: 'Pádel', spots: [{ n: 'Canchas de pádel', x: 265, y: 300 }, { n: 'Canchas de pádel', x: 430, y: 205 }, { n: 'Canchas de pádel', x: 320, y: 110 }, { n: 'Canchas de pádel', x: 200, y: 360 }, { n: 'Canchas de pádel', x: 440, y: 330 }] },
  futbol: { name: 'Fútbol', spots: [{ n: 'Club de barrio', x: 300, y: 200 }, { n: 'Club de barrio', x: 460, y: 300 }, { n: 'Club de barrio', x: 290, y: 85 }] },
  natacion: { name: 'Natación', spots: [{ n: 'Natatorio Parque', x: 230, y: 185 }, { n: 'Natatorio Maipú', x: 445, y: 300 }] },
  ciclismo: { name: 'Ciclismo', spots: [{ n: 'Circuito Chacras', x: 165, y: 365 }, { n: 'Cerro de la Gloria', x: 210, y: 150 }] },
  gimnasio: { name: 'Gimnasio', spots: [] },
  ninguno: { name: 'No hago', spots: [] },
};


const fmtMin = (m: number) => Math.max(2, Math.round(m)) + ' min';

interface S {
  op: Op;
  budget: number;
  people: number;
  kids: boolean;
  pets: boolean;
  work: WorkId;
  mode: ModeId;
  days: number;
  sport: string;
  sportFreq: number;
  moves: ZoneId[];
  likes: ZoneId[];
  loved: Loved[];
  near: string[];
}

/** Minutos y pesos de un viaje. En colectivo cuenta si hay una línea directa (sin trasbordo). */
function trip(mode: Mode, a: Pt, b: Pt) {
  const k = km(a, b);
  if (mode.id !== 'bus') return { t: mode.t(k), c: mode.c(k) };
  const direct = LINES.find((l) => lineKm(a, l) < 0.9 && lineKm(b, l) < 0.9);
  if (direct) return { t: 5 + (lineKm(a, direct) + lineKm(b, direct)) * 12 + k * 3, c: mode.c(k), line: direct.name };
  return { t: 8 + k * 4 + 12, c: mode.c(k) * 2 };
}

// Seres queridos: dónde viven y cuántas veces por semana los visitás. Suma al tiempo de viaje y al match.
type Loved = { id: number; who: string; zone: ZoneId; times: number };
const WHO = ['Mis viejos', 'Mis hijos', 'Mi pareja', 'Abuelos', 'Hermanos', 'Amigos'];

function evalPoint(p: Pt & { zone: ZoneId; sch: number; park: number; pi: number }, s: S) {
  const mode = MODES.find((m) => m.id === s.mode)!;
  const work = WORKS.find((w) => w.id === s.work)!;
  let cost = 0;
  const tripW = work.x === null ? null : trip(mode, p, work as unknown as Pt);
  const tw = tripW ? tripW.t : 0;
  const sp = SPORTS[s.sport];
  let ts = 0;
  let spot: (typeof sp.spots)[number] | null = null;
  sp.spots.forEach((o) => {
    const t = trip(mode, p, o).t;
    if (spot === null || t < ts) {
      ts = t;
      spot = o;
    }
  });
  if (!sp.spots.length && s.sport === 'gimnasio') ts = 5;
  const days = work.x === null ? 0 : s.days;
  const freq = s.sport === 'ninguno' ? 0 : s.sportFreq;
  let tm = 0;
  s.moves.forEach((id) => {
    const r = trip(mode, p, zoneById(id));
    tm += 2 * r.t;
    cost += 2 * r.c;
  });
  let tl = 0;
  const loved = s.loved.map((l) => {
    const r = trip(mode, p, zoneById(l.zone));
    tl += 2 * l.times * r.t;
    cost += 2 * l.times * r.c;
    return { ...l, t: r.t, line: 'line' in r ? r.line : undefined };
  });
  const weekly = 2 * days * tw + 2 * freq * ts + tm + tl;
  if (tripW) cost += 2 * days * tripW.c;
  if (spot) cost += 2 * freq * trip(mode, p, spot).c;
  // Lo que querés tener cerca: distancia a lo más cercano de cada cosa.
  const near = s.near.map((id) => {
    const best = spotsOf(id).reduce<{ k: number; o: Spot | null }>((b, o) => { const k = km(p, o); return k < b.k ? { k, o } : b; }, { k: 99, o: null });
    return { id, name: NEAR[id].name, m: Math.round(best.k * 1000 / 50) * 50, place: best.o?.n };
  });
  const Sn = near.length ? near.reduce((a, n) => a + Math.max(0, 1 - n.m / 2500), 0) / near.length : 0;
  const lines = linesNear(p).map((l) => ({ name: l.name, color: l.color, m: Math.round(lineKm(p, l) * 1000 / 50) * 50 }));
  const St = Math.max(0, Math.min(1, 1 - Math.max(0, weekly - 40) / 520));
  const Sc = s.kids ? 0.6 * p.sch + 0.4 * p.park : s.pets ? 0.3 * p.sch + 0.7 * p.park : 0.5 * p.sch + 0.5 * p.park;
  const Sz = s.likes.length === 0 ? 0.5 : s.likes.includes(p.zone) ? 1 : 0.2;
  const match = Math.min(99, Math.round(100 * (near.length ? 0.38 * St + 0.2 * Sc + 0.15 * Sn + 0.12 * Sz + 0.15 * p.pi : 0.45 * St + 0.25 * Sc + 0.15 * Sz + 0.15 * p.pi)));
  const workLine = tripW && 'line' in tripW ? tripW.line : undefined;
  return { match, tw, ts, tl, loved, near, lines, workLine, cost: Math.round(cost / 100) * 100, spot: spot as { n: string; x: number; y: number } | null, weekly: Math.round(weekly), mode, work };
}

function Ring({ v, size = 54 }: { v: number; size?: number }) {
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,.25)" strokeWidth={5} fill="none" />
      <circle cx={size / 2} cy={size / 2} r={r} stroke="#5EE0B5" strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.22,1,.36,1)' }} />
    </svg>
  );
}

function Stepper({ label, value, onChange, min, max, unit }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; unit?: string }) {
  return (
    <div className="stepper">
      <button type="button" aria-label={`${label}: menos`} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <strong>{value}</strong>
      <button type="button" aria-label={`${label}: más`} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      {unit && <span className="small">{unit}</span>}
    </div>
  );
}

export function BuscaTuCasa() {
  const [s, setS] = useState<S>({ op: 'venta', budget: 200000, people: 4, kids: true, pets: false, work: 'centro', mode: 'auto', days: 5, sport: 'padel', sportFreq: 3, moves: ['lujan'], likes: ['gc', 'ciudad'], loved: [], near: ['super', 'farmacia'] });
  const [selId, setSel] = useState<number | null>(null);
  const real = useRealSpots();
  const live = useLive();
  const set = (patch: Partial<S>) => {
    setS((x) => ({ ...x, ...patch }));
    track('btc_input', { patch });
  };
  const toggleNear = (id: string) => set({ near: s.near.includes(id) ? s.near.filter((x) => x !== id) : [...s.near, id] });
  const toggle = (k: 'moves' | 'likes', id: ZoneId) => set({ [k]: s[k].includes(id) ? s[k].filter((x) => x !== id) : [...s[k], id] } as Partial<S>);
  const isV = s.op === 'venta';
  const fmt = (v: number) => (isV ? fmtC(v, 'USD') : fmtC(v, 'ARS') + '/mes');

  const zoneEval = useMemo(() => ZONES.map((z) => ({ z, e: evalPoint({ x: z.x, y: z.y, zone: z.id, sch: 0.7, park: 0.7, pi: 0.6 }, s) })), [s]);
  const best = [...zoneEval].sort((a, b) => b.e.match - a.e.match)[0];
  const pool = allProps().filter((p) => p.op === s.op && p.price > 0 && (p.region || 'gran-mendoza') === 'gran-mendoza' && tipoDef(p.tipo).group === 'vivienda');
  const fit = pool.filter((p) => p.price <= s.budget && fitsPeople(p, s.people) && (!s.pets || p.pets));
  const ranked = useMemo(
    () => fit.map((p) => ({ p, e: evalPoint({ ...p, zone: p.zona, ...(p.business ? { sch: 0.7, park: 0.7 } : {}) }, s) })).sort((a, b) => b.e.match - a.e.match),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [s, real, live],
  );
  const fitIds = new Set(fit.map((p) => p.id));
  const pick = (id: number, match: number) => {
    setSel(id);
    track('btc_select', { match }, id);
    if (window.innerWidth < 1000) setTimeout(() => document.getElementById('ficha-barrio')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const sel = ranked.find((r) => r.p.id === selId) ?? ranked[0];

  const why = (p: Prop, e: ReturnType<typeof evalPoint>) => {
    const w: string[] = [];
    if (e.work.x !== null) w.push(`${fmtMin(e.tw)} al trabajo en ${e.mode.name.toLowerCase()}`);
    else w.push('Trabajás remoto: el barrio pesa más');
    if (e.spot) w.push(`${fmtMin(e.ts)} a ${e.spot.n}`);
    if (e.workLine) w.push(`Colectivo directo al trabajo (${e.workLine})`);
    else if (e.lines.length) w.push(`${e.lines[0].name} a ${e.lines[0].m} m`);
    const close = [...e.near].sort((a, b) => a.m - b.m)[0];
    if (close && close.m <= 600) w.push(`${close.name} a ${close.m} m`);
    const near = [...e.loved].sort((a, b) => a.t - b.t)[0];
    if (near) w.unshift(`${fmtMin(near.t)} a ${near.who.replace(/^Mis? /, 'tus ').replace(/^Mi /, 'tu ').toLowerCase()}`);
    // Escuelas y plazas son números de muestra: en avisos reales no se dicen.
    if (p.business) { /* sin dato */ } else if (s.kids && p.sch >= 0.75) w.push('Escuela a pocas cuadras');
    else if (p.park >= 0.75) w.push('Plaza o parque cerca');
    const c = m2Compare(p);
    if (c?.tone === 'good' && c.pct >= 8) w.push(`m² ${c.text}`);
    return w.slice(0, 3);
  };

  const pins: { x: number; y: number; icon: string; name: string }[] = [];
  const w = WORKS.find((x) => x.id === s.work)!;
  if (w.x !== null) pins.push({ x: w.x, y: w.y!, icon: 'T', name: w.name });
  s.loved.forEach((l) => pins.push({ x: zoneById(l.zone).x + 18, y: zoneById(l.zone).y - 26, icon: '♥', name: l.who }));
  SPORTS[s.sport].spots.slice(0, 2).forEach((o, i) => pins.push({ x: o.x, y: o.y, icon: 'D', name: i === 0 ? SPORTS[s.sport].name : '' }));

  return (
    <div className="wrap btc">
      <aside className="panel" aria-label="Tu semana">
        <div className="step">
          <h2><span>1</span>¿Qué buscás?</h2>
          <Seg label="Operación" options={[['venta', 'Comprar'], ['alquiler', 'Alquilar']] as [Op, string][]} value={s.op} onChange={(op) => set({ op, budget: op === 'venta' ? 200000 : 1500000 })} />
          <label htmlFor="budget" className="small" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
            <span>Presupuesto máximo</span>
            <strong style={{ color: 'var(--text)' }}>{fmt(s.budget)}</strong>
          </label>
          <input id="budget" type="range" min={isV ? 60000 : 300000} max={isV ? 350000 : 2800000} step={isV ? 5000 : 50000} value={s.budget} onChange={(e) => set({ budget: Number(e.target.value) })} />
        </div>
        <div className="step">
          <h2><span>2</span>¿Quiénes viven?</h2>
          <Stepper label="Personas" value={s.people} min={1} max={8} onChange={(people) => set({ people })} unit="personas" />
          <div className="chips" style={{ marginTop: 10 }}>
            <button className="chip" aria-pressed={s.kids} onClick={() => set({ kids: !s.kids })}>Con chicos</button>
            <button className="chip" aria-pressed={s.pets} onClick={() => set({ pets: !s.pets })}>Con mascota</button>
          </div>
        </div>
        <div className="step">
          <h2><span>3</span>¿Dónde laburás?</h2>
          <div className="chips">
            {WORKS.map((x) => (
              <button key={x.id} className="chip" aria-pressed={s.work === x.id} onClick={() => set({ work: x.id })}>{x.name}</button>
            ))}
          </div>
          <div className="small" style={{ margin: '10px 0 6px' }}>Te movés en</div>
          <div className="chips" role="group" aria-label="Cómo te movés">
            {MODES.map((m) => <button key={m.id} className="chip" aria-pressed={s.mode === m.id} onClick={() => set({ mode: m.id as ModeId })}>{m.name}</button>)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
            <span className="small">Días presenciales</span>
            <Stepper label="Días" value={s.days} min={0} max={7} onChange={(days) => set({ days })} />
          </div>
        </div>
        <div className="step">
          <h2><span>4</span>¿Qué deporte hacés?</h2>
          <div className="chips">
            {Object.entries(SPORTS).map(([k, v]) => (
              <button key={k} className="chip" aria-pressed={s.sport === k} onClick={() => set({ sport: k })}>{v.name}</button>
            ))}
          </div>
          {s.sport !== 'ninguno' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
              <span className="small">Veces por semana</span>
              <Stepper label="Veces" value={s.sportFreq} min={0} max={7} onChange={(sportFreq) => set({ sportFreq })} />
            </div>
          )}
        </div>
        <div className="step">
          <h2><span>5</span>¿Dónde viven tus seres queridos?</h2>
          <p className="small" style={{ margin: '0 0 8px' }}>Familia, hijos, pareja o amigos que visitás seguido. Sumamos esos viajes a tu semana.</p>
          {s.loved.map((l) => (
            <div key={l.id} className="loved">
              <b>♥ {l.who}</b>
              <select className="select" aria-label={`Dónde viven ${l.who}`} value={l.zone} onChange={(e) => set({ loved: s.loved.map((x) => (x.id === l.id ? { ...x, zone: e.target.value as ZoneId } : x)) })}>
                {ZONES.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
              </select>
              <Stepper label={`Visitas a ${l.who}`} value={l.times} min={1} max={7} onChange={(times) => set({ loved: s.loved.map((x) => (x.id === l.id ? { ...x, times } : x)) })} unit="por semana" />
              <button type="button" className="loved-x" aria-label={`Quitar ${l.who}`} onClick={() => set({ loved: s.loved.filter((x) => x.id !== l.id) })}>×</button>
            </div>
          ))}
          <div className="chips">
            {WHO.filter((w) => !s.loved.some((l) => l.who === w)).map((w) => (
              <button key={w} className="chip" onClick={() => set({ loved: [...s.loved, { id: Date.now(), who: w, zone: s.likes[0] ?? 'ciudad', times: 1 }] })}>+ {w}</button>
            ))}
          </div>
        </div>
        <div className="step">
          <h2><span>6</span>¿Qué querés tener cerca?</h2>
          <div className="chips">
            {Object.entries(NEAR).map(([k, v]) => <button key={k} className="chip" aria-pressed={s.near.includes(k)} onClick={() => toggleNear(k)}>{v.name}</button>)}
          </div>
          <p className="small" style={{ margin: '8px 0 0' }}>Las paradas de colectivo y metrotranvía se tienen en cuenta siempre que te muevas en colectivo.</p>
        </div>
        <div className="step">
          <h2><span>7</span>¿Por dónde más te movés?</h2>
          <p className="small" style={{ margin: '0 0 8px' }}>Facultad, salidas, compras. Sumamos un viaje ida y vuelta por semana a cada zona.</p>
          <div className="chips">
            {ZONES.map((z) => (
              <button key={z.id} className="chip" aria-pressed={s.moves.includes(z.id)} onClick={() => toggle('moves', z.id)}>{z.name}</button>
            ))}
          </div>
        </div>
        <div className="step">
          <h2><span>8</span>Zonas que te gustan</h2>
          <div className="chips">
            {ZONES.map((z) => (
              <button key={z.id} className="chip" aria-pressed={s.likes.includes(z.id)} onClick={() => toggle('likes', z.id)}>{z.name}</button>
            ))}
          </div>
        </div>
      </aside>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
        <section className="panel" aria-label="Tu semana en el mapa" style={{ padding: 18, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 18 }}>
          <div style={{ gridColumn: 'span 2', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
              <h2 className="h2" style={{ fontSize: 22 }}>Tu semana en el mapa</h2>
              <span className="small">Anillo verde más grueso = mejor zona para vos</span>
            </div>
            <svg viewBox="80 0 480 440" role="img" aria-label="Mapa de zonas coloreadas según el match con tu semana" style={{ width: '100%', height: 'auto', marginTop: 10, background: '#EFE8DC', borderRadius: 14 }}>
              <path d="M 95 40 C 140 120 150 250 120 430" stroke="#E2D8C9" strokeWidth="22" fill="none" strokeLinecap="round" />
              <text x="100" y="425" fill="#8A84A0" fontSize="12">Precordillera</text>
              {zoneEval.map(({ z, e }) => (
                <g key={z.id}>
                  <circle cx={z.x} cy={z.y} r={62} fill={ZONE_ART[z.id].bg} stroke="#FF5B36" strokeOpacity={0.15 + Math.pow(e.match / 100, 2) * 0.85} strokeWidth={Math.round(2 + Math.pow(e.match / 100, 3) * 12)} style={{ transition: 'stroke-width .6s cubic-bezier(.34,1.56,.64,1), stroke-opacity .4s' }} />
                  <ZoneShapes id={z.id} x={z.x} y={z.y - 12} scale={0.8} />
                </g>
              ))}
              {pool.map((p) => {
                const on = p.id === sel?.p.id;
                return <circle key={p.id} className="dot" cx={p.x} cy={p.y} r={on ? 10 : fitIds.has(p.id) ? 6 : 3.5} fill={on ? '#17153B' : fitIds.has(p.id) ? '#FF5B36' : '#CFC5B6'} stroke="#fff" strokeWidth={2} />;
              })}
              {LINES.map((l) => (
                <polyline key={l.id} points={l.pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke={l.color} strokeWidth={s.mode === 'bus' ? 4 : 2} strokeOpacity={s.mode === 'bus' ? 0.75 : 0.25} strokeDasharray={l.id.startsWith('mt') ? undefined : '6 5'} strokeLinecap="round" />
              ))}
              {s.near.flatMap((id) => (sel ? [...spotsOf(id)].sort((a, b) => km(sel.p, a) - km(sel.p, b)).slice(0, real ? 3 : 99) : spotsOf(id)).map((q, i) => (
                <g key={id + i}><circle cx={q.x} cy={q.y} r={7} fill="#fff" stroke="#17153B" strokeWidth={1.5} /><text x={q.x} y={q.y + 3.5} textAnchor="middle" fontSize="9" fontWeight={700} fill="#17153B">{NEAR[id].icon}</text></g>
              )))}
              {pins.map((p, i) => (
                <g key={i} style={{ animation: 'pop .5s var(--spring) backwards', animationDelay: `${i * 80}ms`, transformBox: 'fill-box', transformOrigin: 'center' }}>
                  <rect x={p.x - 11} y={p.y - 11} width={22} height={22} rx={6} fill={p.icon === "♥" ? "#D6336C" : "#C2410C"} />
                  <text x={p.x} y={p.y + 4} textAnchor="middle" fill="#fff" fontSize="12" fontWeight={700}>{p.icon}</text>
                  {p.name && <text x={p.x + 15} y={p.y + 4} fill="#9A3412" fontSize="12" fontWeight={600}>{p.name}</text>}
                </g>
              ))}
              {zoneEval.map(({ z, e }) => (
                <g key={'l' + z.id}>
                  <rect x={z.x - 48} y={z.y + 18} width={96} height={34} rx={10} fill="#fff" fillOpacity={0.96} />
                  <text x={z.x} y={z.y + 32} textAnchor="middle" fill="#17153B" fontSize="12" fontWeight={600}>{z.name}</text>
                  <text x={z.x} y={z.y + 47} textAnchor="middle" fill="#0B6B53" fontSize="12" fontWeight={700}>{e.match}% match</text>
                </g>
              ))}
            </svg>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: 'var(--ink)', color: '#fff', borderRadius: 16, padding: 16, display: 'flex', gap: 14, alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Ring v={best.e.match} size={64} />
                <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 15 }}>{best.e.match}%</span>
              </div>
              <div>
                <div style={{ fontSize: 13, color: 'var(--mint)', fontWeight: 600 }}>Mejor zona para tu semana</div>
                <div key={best.z.id} className="display" style={{ fontSize: 26, fontWeight: 700, animation: 'cardin .4s var(--spring)' }}>{best.z.name}</div>
                <div style={{ fontSize: 13, color: 'var(--soft)' }}>{best.e.weekly} min de viaje por semana</div>
              </div>
            </div>
            <div className="box" style={{ gap: 6 }}>
              <div className="small" style={{ fontWeight: 600 }}>Cómo calculamos el match</div>
              {[['Traslados de la semana', 45], ['Servicios según tu perfil', 25], ['Zonas que te gustan', 15], ['Precio vs. el barrio', 15]].map(([k, v]) => (
                <div key={k as string}>
                  <div style={{ fontSize: 13, display: 'flex', justifyContent: 'space-between' }}><span>{k}</span><strong>{v} %</strong></div>
                  <div className="meter"><b style={{ width: `${(v as number) * 2}%` }} /></div>
                </div>
              ))}
            </div>
            <p className="tiny" style={{ margin: 0 }}>Mapa esquemático, no a escala.</p>
          </div>
        </section>

        <section aria-label="Resultados" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
            <h2 className="h2" style={{ fontSize: 24 }}>{ranked.length} {ranked.length === 1 ? 'propiedad encaja' : 'propiedades encajan'} con tu semana</h2>
            <span className="small">Ordenadas por match · {pool.length - ranked.length} descartadas por presupuesto, tamaño o mascotas</span>
          </div>
          {ranked.length === 0 && (
            <div style={{ background: 'var(--card)', border: '1px dashed #D3C8B8', borderRadius: 18, padding: 24, color: 'var(--muted)' }}>
              No hay propiedades con estos filtros. Probá subir el presupuesto o bajar la cantidad de personas.
            </div>
          )}
          <div className="grid-cards">
            {ranked.slice(0, 12).map(({ p, e }, i) => {
              const on = p.id === sel?.p.id;
              return (
                <div key={p.id} role="button" tabIndex={0} className={'pcard' + (on ? ' sel' : '')} style={{ animationDelay: `${i * 40}ms`, cursor: 'pointer' }} onClick={() => pick(p.id, e.match)} onKeyDown={(ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), pick(p.id, e.match))} aria-pressed={on}>
                  <div className="cover" style={{ background: ZONE_ART[p.zona].bg, height: 140 }}>
                    {p.photos?.[0]
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={p.photos[0] + '-800.webp'} alt="" loading="lazy" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <svg viewBox="-50 -48 100 72" className="art" aria-hidden="true"><ZoneShapes id={p.zona} /></svg>}
                    <span className="badge" style={{ position: 'absolute', top: 10, left: 10 }}>#{i + 1}</span>
                    <span className="match-badge" style={{ position: 'absolute', bottom: 10, right: 10 }}>{e.match}% match</span>
                    <FavButton id={p.id} />
                  </div>
                  {!p.business && <div className="demo-band">DEMO · propiedad de ejemplo</div>}
                  <div className="pbody">
                    <span className="price">{fmt(p.price)}</span>
                    <span className="small">{p.tipo} · {p.barrio}, {zoneById(p.zona).name}</span>
                    <span className="small">{p.m2 ? `${p.m2} m² · ` : ''}{p.dorms} dorm. · {p.baths} {p.baths > 1 ? 'baños' : 'baño'}{p.pets ? ' · acepta mascotas' : ''}</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 6, borderTop: '1px solid var(--line-2)' }}>
                      {why(p, e).map((x) => (
                        <div key={x} style={{ fontSize: 13, color: 'var(--green-dd)', display: 'flex', gap: 6 }}>
                          <span aria-hidden="true" style={{ color: 'var(--green)', fontWeight: 700 }}>✓</span>{x}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {sel && (
          <section key={sel.p.id} id="ficha-barrio" className="panel" aria-label="Ficha de barrio" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, animation: 'cardin .45s var(--ease)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'baseline' }}>
              <h2 className="h2" style={{ fontSize: 22 }}>Tu semana desde {sel.p.calle ? sel.p.calle + ', ' : ''}{sel.p.barrio}</h2>
              <span style={{ fontSize: 14, color: 'var(--green-d)', fontWeight: 700 }}>{sel.e.match}% match · {sel.e.weekly} min de viaje por semana{sel.e.cost ? ` · ~$ ${sel.e.cost.toLocaleString('es-AR')} por semana en ${modeShort(sel.e.mode).toLowerCase()}` : ''}</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="table">
                <thead>
                  <tr><th>Tu lugar</th>{MODES.map((m) => <th key={m.id} style={{ fontWeight: m.id === s.mode ? 800 : undefined }}>{modeShort(m)}</th>)}</tr>
                </thead>
                <tbody>
                  {[
                    ...(sel.e.work.x !== null ? [{ name: 'Trabajo · ' + sel.e.work.name, x: sel.e.work.x, y: sel.e.work.y! }] : []),
                    ...(sel.e.spot ? [{ name: SPORTS[s.sport].name + ' · ' + sel.e.spot.n, x: sel.e.spot.x, y: sel.e.spot.y }] : []),
                    ...s.loved.map((l) => ({ name: `♥ ${l.who} · ${zoneById(l.zone).name} (${l.times}× sem.)`, x: zoneById(l.zone).x, y: zoneById(l.zone).y })),
                    ...s.moves.map((id) => ({ name: 'Te movés a · ' + zoneById(id).name, x: zoneById(id).x, y: zoneById(id).y })),
                  ].map((o) => {
                    return (
                      <tr key={o.name}>
                        <td style={{ fontWeight: 600 }}>{o.name}</td>
                        {MODES.map((m) => {
                          const r = trip(m, sel.p, o);
                          return <td key={m.id} style={{ fontWeight: m.id === s.mode ? 700 : 400, whiteSpace: 'nowrap' }}>{fmtMin(r.t)}{r.c ? <div className="tiny" style={{ color: 'var(--muted)' }}>$ {r.c.toLocaleString('es-AR')}</div> : null}</td>;
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="near-row">
              <div><b>Colectivos cerca</b>{sel.e.lines.length ? sel.e.lines.map((l) => <span key={l.name} className="line-pill" style={{ borderColor: l.color }}><i style={{ background: l.color }} />{l.name} · {l.m} m</span>) : <span className="small">Ninguna línea a menos de 900 m</span>}{sel.e.workLine && <span className="small" style={{ color: 'var(--green-d)', fontWeight: 600 }}> · directo a tu trabajo</span>}</div>
              {sel.e.near.length > 0 && <div><b>Cerca</b>{sel.e.near.map((n) => <span key={n.id} className="line-pill" title={n.place}>{n.name}{n.place ? `: ${n.place}` : ''} · {n.m < 1000 ? `${n.m} m` : `${(n.m / 1000).toFixed(1)} km`}</span>)}</div>}
              <p className="tiny" style={{ margin: 0, color: 'var(--muted)' }}>{real || hasReal() ? 'Lugares: © OpenStreetMap. Recorridos de colectivo de ejemplo hasta cargar los reales.' : 'Lugares y recorridos de ejemplo hasta cargar los datos reales de mapas y colectivos.'} Tiempos y costos aproximados, calculados por zona.</p>
            </div>
            <div className="stats">
              <div className="stat"><div className="k">Precio m² vs. zona</div><div className="v" style={{ fontSize: 17 }}>{((c) => (!c ? 'Sin datos' : c.tone === 'even' ? 'En el promedio' : `${c.pct} % más ${c.tone === 'good' ? 'barato' : 'caro'}`))(m2Compare(sel.p))}</div></div>
              {!sel.p.business && <><div className="stat"><div className="k">Escuelas a menos de 800 m</div><div className="v">{Math.max(1, Math.round(sel.p.sch * 5))}</div></div>
              <div className="stat"><div className="k">Plaza o parque más cercano</div><div className="v">{Math.round((1 - sel.p.park) * 900 + 100)} m</div></div></>}
              <div className="stat"><div className="k">Publicada por</div><div className="v" style={{ fontSize: 17 }}>{sel.p.business ? sel.p.business.name : <>{sel.p.src} {sel.p.src > 1 ? 'inmobiliarias' : 'inmobiliaria'}</>}</div></div>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <Link href={`/propiedad/${propSlug(sel.p)}`} className="btn btn-primary" data-track="btc_ver_ficha" data-prop={sel.p.id}>Ver la ficha completa</Link>
              <a href="#" className="btn btn-line" data-track="btc_lista_compartida" data-prop={sel.p.id}>Guardar en lista compartida</a>
              <button className="btn btn-line" data-track="btc_alerta" data-prop={sel.p.id} onClick={() => askWatch(sel.p.id)}>Avisame si baja de precio</button>
            </div>
          </section>
        )}

        <BannerSlot slot="btc" ctx={{ op: s.op, zonas: best ? [best.z.id] : [] }} />
      </div>
    </div>
  );
}
