'use client';
import { ColsPicker } from '../ColsPicker';
import { ShareButton } from '../ShareButton';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PropertyCard } from '../PropertyCard';
import { Ficha } from '../Ficha';
import { Seg } from '../Seg';
import { ZoneShapes } from '../ZoneArt';
import { IconBuilding, IconFilter, IconHouse } from '../Icons';
import { liveRegions, regionName } from '@/lib/geo';
import type { GeoView } from '@/lib/geo-state';
import { DOLAR, ZONES, zonesOf, setGeoHide, barrioOn, allProps, avgM2, conv, fmtC, propById, shortC, zoneName } from '@/lib/data';
import { useLive } from '@/lib/live';
import { ZONE_ART } from '@/lib/zone-art';
import { AlertSheet } from './AlertSheet';
import { NearBar, distLabel, useNearMe } from './NearMe';
import { BannerSlot, BannerView, useBanners } from '../ads/Banner';
import { useRealSpots } from '@/lib/places-client';
import { PLACE_CATS } from '@/lib/places-cats';
import { GROUPS, TIPOS, attrsFor, tipoDef, ATTRS } from '@/lib/tipos';
import type { Currency, Tipo } from '@/lib/types';
import { EXTRAS, ORIENTS, Filters, displayPrice, filtersFromParams, filtersToQuery, freshFilters, passes, search, distFrom, type Extra } from '@/lib/search';
import { track } from '@/lib/track';
import { OP_TXT, addDays } from '@/lib/temporario';
import type { Op, ZoneId } from '@/lib/types';

const PER = 12;

function useAnimatedNumber(n: number) {
  const [v, setV] = useState(n);
  const from = useRef(n);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 350);
      const e = 1 - Math.pow(1 - k, 3);
      setV(Math.round(a + (n - a) * e));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = n;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [n]);
  return v;
}

/** Montos de ejemplo para el texto de ayuda del precio, según operación y moneda. */
const PRICE_EG: Record<Filters['op'], Record<Currency, string>> = {
  venta: { USD: '150.000', ARS: '200.000.000' },
  alquiler: { ARS: '800.000', USD: '600' },
  temporario: { ARS: '80.000', USD: '60' },
};
/** De a cuánto se redondean los montos al convertirlos o al tocar una barra del histograma. */
const priceUnit = (cur: Currency, venta: boolean) => (cur === 'USD' ? (venta ? 1000 : 10) : venta ? 1_000_000 : 10_000);

export function SearchApp({ geo, views, dolar }: { geo?: GeoView; views?: Record<number, number>; /** Dólar del día (blue); si no vino, el de referencia. */ dolar?: number }) {
  const rate = dolar && dolar > 0 ? dolar : DOLAR;
  // Zonas y barrios apagados desde el super admin: se esconden antes de calcular nada.
  if (geo) setGeoHide(geo.offZones, geo.offBarrios);
  const regions = geo?.regions ?? liveRegions().map((r) => ({ slug: r.region.slug, name: r.region.name }));
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const f = useMemo(() => filtersFromParams(sp), [sp]);
  const fichaId = Number(sp.get('p')) || null;
  const [shown, setShown] = useState(PER);
  const [drawer, setDrawer] = useState(false);
  const [alert, setAlert] = useState<'' | 'boton' | 'sin_resultados'>('');
  const [priceNote, setPriceNote] = useState('');
  const openedHere = useRef(false);

  const set = useCallback(
    (patch: Partial<Filters>) => {
      const next = { ...f, ...patch };
      // Desde mayor que hasta: en vez de quedarse sin resultados, se da vuelta el rango y se avisa.
      if (('pmin' in patch || 'pmax' in patch) && next.pmin != null && next.pmax != null && next.pmin > next.pmax) {
        [next.pmin, next.pmax] = [next.pmax, next.pmin];
        setPriceNote('El “desde” era mayor que el “hasta”: los dimos vuelta.');
      } else if ('pmin' in patch || 'pmax' in patch || 'cur' in patch) setPriceNote('');
      setShown(PER);
      router.replace(path + filtersToQuery(next), { scroll: false });
      track('filter', { patch });
    },
    [f, path, router],
  );

  const live = useLive();
  const realSpots = useRealSpots(f.near.length > 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const near = useNearMe();
  const origin = f.sort === 'cerca' ? near.origin : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => search(f, { origin, views, rate }), [f, live, realSpots, origin, views, rate]);
  const adCtx = useMemo(() => ({ zonas: f.zonas, op: f.op, tipo: f.tipo === 'all' ? undefined : f.tipo }), [f.zonas, f.op, f.tipo]);
  const inline = useBanners('buscar_lista', adCtx, 3);
  const count = useAnimatedNumber(list.length);
  const isV = f.op === 'venta';
  const isT = f.op === 'temporario';
  const opEn = OP_TXT[f.op].en;
  const cur = f.cur;
  const base = allProps().filter((p) => p.op === f.op && (p.region || 'gran-mendoza') === (f.region || 'gran-mendoza'));
  const hasViews = !!views && Object.keys(views).length > 0;
  const hasRatings = base.some((p) => p.rating);
  const fromTxt = near.origin?.from === 'gps' ? 'de vos' : near.origin ? 'de ' + zoneName(near.origin.from as ZoneId) : '';
  const pickSort = (sort: Filters['sort']) => {
    set({ sort });
    // Pedir permiso en el mismo toque (si no, el navegador puede no mostrar el cartel).
    if (sort === 'cerca' && !near.origin) near.ask(base);
  };

  // ——— Ficha (modal) ———
  const openFicha = (id: number) => {
    openedHere.current = true;
    const q = new URLSearchParams(sp.toString());
    q.set('p', String(id));
    router.push(path + '?' + q.toString(), { scroll: false });
  };
  const closeFicha = useCallback(() => {
    if (openedHere.current) {
      openedHere.current = false;
      router.back();
    } else {
      const q = new URLSearchParams(sp.toString());
      q.delete('p');
      const s = q.toString();
      router.replace(path + (s ? '?' + s : ''), { scroll: false });
    }
  }, [path, router, sp]);
  useEffect(() => {
    if (!fichaId) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && closeFicha();
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [fichaId, closeFicha]);
  const ficha = fichaId ? propById(fichaId) : undefined;
  useEffect(() => {
    if (!drawer) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [drawer]);

  // ——— Zonas ———
  const RZ = zonesOf(f.region);
  const toggleZone = (id: ZoneId) => {
    const on = f.zonas.includes(id);
    const zonas = on ? f.zonas.filter((x) => x !== id) : [...f.zonas, id];
    const keepB = f.barrio && (zonas.length === 0 || zonas.some((z) => ZONES.find((x) => x.id === z)!.barrios.includes(f.barrio)));
    set({ zonas, barrio: keepB ? f.barrio : '' });
  };
  const zoneCount = (id: ZoneId) => base.filter((p) => p.zona === id && passes(p, f, { skipZona: true, rate })).length;
  const visibleZones = f.zonas.length ? RZ.filter((z) => f.zonas.includes(z.id)) : RZ;

  // ——— Histograma de precios ———
  const hAll = base.map((p) => displayPrice(p, cur, rate));
  const hv = base.filter((p) => passes(p, f, { skipPrice: true, rate })).map((p) => displayPrice(p, cur, rate));
  const lo = Math.min(...hAll);
  const hi = Math.max(...hAll);
  const NB = 14;
  const step = (hi - lo) / NB || 1;
  const counts = Array.from({ length: NB }, (_, i) => hv.filter((v) => v >= lo + i * step && (i === NB - 1 ? v <= hi : v < lo + (i + 1) * step)).length);
  const maxC = Math.max(1, ...counts);
  const pmn = f.pmin ?? -Infinity;
  const pmx = f.pmax ?? Infinity;
  const unit = priceUnit(cur, isV);
  const roundTo = (v: number) => Math.round(v / unit) * unit;
  // Al cambiar de moneda, los montos elegidos se pasan a la otra moneda (redondeados) en vez de borrarse.
  const pickCur = (c: Currency) => {
    if (c === cur) return;
    const u = priceUnit(c, isV);
    const cv = (v: number | null) => (v == null ? null : Math.max(u, Math.round(conv(v, cur, c, rate) / u) * u));
    set({ cur: c, pmin: cv(f.pmin), pmax: cv(f.pmax) });
  };
  const rangeLabel = f.pmin == null && f.pmax == null ? 'Cualquier precio' : f.pmin == null ? 'Hasta ' + fmtC(f.pmax!, cur) : f.pmax == null ? 'Desde ' + fmtC(f.pmin, cur) : fmtC(f.pmin, cur) + ' a ' + fmtC(f.pmax, cur);

  // ——— Chips activos ———
  const active: { label: string; remove: Partial<Filters> }[] = [];
  if (f.tipo !== 'all') active.push({ label: tipoDef(f.tipo).short, remove: { tipo: 'all', ax: [], amin: {} } });
  f.ax.forEach((k) => active.push({ label: ATTRS.find((a) => a.k === k)?.label ?? k, remove: { ax: f.ax.filter((x) => x !== k) } }));
  Object.entries(f.amin).forEach(([k, v]) => { const a = ATTRS.find((x) => x.k === k); active.push({ label: `${a?.label ?? k}: ${v}+ ${a?.unit ?? ''}`.trim(), remove: { amin: Object.fromEntries(Object.entries(f.amin).filter(([x]) => x !== k)) } }); });
  f.zonas.forEach((id) => active.push({ label: zoneName(id), remove: { zonas: f.zonas.filter((x) => x !== id), barrio: '' } }));
  if (f.barrio) active.push({ label: f.barrio, remove: { barrio: '' } });
  if (f.dorm) active.push({ label: f.dorm + '+ dorm.', remove: { dorm: 0 } });
  if (f.pmin != null) active.push({ label: 'Desde ' + fmtC(f.pmin, cur), remove: { pmin: null } });
  if (f.pmax != null) active.push({ label: 'Hasta ' + fmtC(f.pmax, cur), remove: { pmax: null } });
  f.extras.forEach((k) => active.push({ label: EXTRAS.find((e) => e[0] === k)![1], remove: { extras: f.extras.filter((x) => x !== k) } }));
  f.orient.forEach((o) => active.push({ label: 'Orientación ' + o.toLowerCase(), remove: { orient: f.orient.filter((x) => x !== o) } }));
  if (f.q) active.push({ label: `“${f.q}”`, remove: { q: '' } });
  if (isT && f.llegada) active.push({ label: `Llegada ${f.llegada.split('-').reverse().slice(0, 2).join('/')}${f.noches ? ` · ${f.noches} noches` : ''}`, remove: { llegada: '', noches: 0 } });
  if (f.hues) active.push({ label: isT ? f.hues + ' personas' : `Somos ${f.hues}`, remove: { hues: 0 } });
  f.near.forEach((c) => active.push({ label: 'Cerca: ' + (PLACE_CATS.find((x) => x.id === c)?.name ?? c), remove: { near: f.near.filter((x) => x !== c) } }));
  const nActive = active.filter((a) => !('zonas' in a.remove)).length;

  const where = f.barrio || (f.zonas.length === 1 ? zoneName(f.zonas[0]) : f.zonas.length > 1 ? f.zonas.length + ' zonas' : regionName(f.region ?? 'gran-mendoza'));
  const td = f.tipo === 'all' ? null : tipoDef(f.tipo);
  const tipoTxt = td ? td.plural : 'propiedades';
  const tax = f.tipo === 'all' ? [] : attrsFor(f.tipo);
  const pickTipo = (t: Tipo | 'all') => set({ tipo: t, ax: [], amin: {}, ...(t !== 'all' && !tipoDef(t).rooms ? { dorm: 0 } : {}) });
  const alertSummary = [
    `${td ? td.name : 'Propiedad'} ${opEn} en ${where}`,
    f.llegada ? `llegando el ${f.llegada.split('-').reverse().slice(0, 2).join('/')}${f.noches ? `, ${f.noches} noches` : ''}` : '',
    f.hues ? `${f.hues} personas` : '',
    f.dorm ? `${f.dorm}+ dormitorios` : '',
    f.pmax != null ? `hasta ${f.cur === 'USD' ? 'USD' : '$'} ${f.pmax.toLocaleString('es-AR')}` : '',
    ...f.extras.map((k) => EXTRAS.find((e) => e[0] === k)?.[1].toLowerCase() ?? ''),
    f.orient.length ? 'orientación ' + f.orient.map((o) => o.toLowerCase()).join(' o ') : '',
  ].filter(Boolean).join(', ');
  const stats = RZ.map((z) => ({ z, v: conv(avgM2(f.op, z.id), isV ? 'USD' : 'ARS', cur, rate) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const maxV = stats[0]?.v ?? 1;
  const listIds = new Set(list.map((p) => p.id));

  return (
    <>
      <section aria-label="Buscar" className="sbar">
        <div className="wrap sbar-in">
          <form
            className="sbar-ya"
            onSubmit={(e) => {
              e.preventDefault();
              const t = (e.currentTarget.elements.namedItem('yaq') as HTMLInputElement).value;
              window.dispatchEvent(new CustomEvent('ya:ask', { detail: { text: t } }));
              (e.currentTarget.elements.namedItem('yaq') as HTMLInputElement).value = '';
            }}
          >
            <span className="ya-av" aria-hidden="true">moya</span>
            <label htmlFor="yaq" className="sr-only">Contale a Moya qué buscás</label>
            <input id="yaq" name="yaq" placeholder="Contale a Moya qué buscás: “casa con patio cerca del Parque”" autoComplete="off" />
            <button className="btn btn-primary" type="submit">Preguntar</button>
          </form>
          <div className="sbar-row">
            <Seg label="Operación" options={[['venta', 'Comprar'], ['alquiler', 'Alquilar'], ['temporario', 'Temporarios']] as [Op, string][]} value={f.op} onChange={(op) => router.replace(path + filtersToQuery({ ...freshFilters(op), region: f.region }), { scroll: false })} />
            <label className="sr-only" htmlFor="tipo-top">Tipo de propiedad</label>
            <select id="tipo-top" className="select sbar-tipo" value={f.tipo} onChange={(e) => pickTipo(e.target.value as Tipo | 'all')}>
              <option value="all">Todos los tipos</option>
              {GROUPS.map((g) => <optgroup key={g.id} label={g.name}>{TIPOS.filter((t) => t.group === g.id).map((t) => <option key={t.id} value={t.id}>{t.short}</option>)}</optgroup>)}
            </select>
            <div className="sbar-zones">
              {regions.length > 1 && (
                <select className="select sbar-region" aria-label="Región" value={f.region ?? 'gran-mendoza'} onChange={(e) => set({ region: e.target.value, zonas: [], barrio: '' })}>
                  {regions.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
                </select>
              )}
              {RZ.map((z) => (
                <button key={z.id} className="chip" aria-pressed={f.zonas.includes(z.id)} onClick={() => toggleZone(z.id)}>
                  <span className="zdot" style={{ background: ZONE_ART[z.id].bg }} />
                  {z.name}
                </button>
              ))}
            </div>
            <button className="btn btn-dark" onClick={() => { setDrawer(true); track('filters_open'); }} aria-expanded={drawer}>
              <IconFilter size={18} /> Filtros{nActive ? ` · ${nActive}` : ''}
            </button>
          </div>
          {isT && <TempBar f={f} set={set} />}
        </div>
      </section>

      {drawer && (
        <div className="scrim drawer-scrim" onClick={(e) => e.target === e.currentTarget && setDrawer(false)}>
          <aside className="drawer" role="dialog" aria-modal="true" aria-label="Filtros">
            <div className="drawer-head">
              <strong className="display" style={{ fontSize: 22 }}>Filtros</strong>
              <button className="close-x" style={{ position: 'static' }} onClick={() => setDrawer(false)} aria-label="Cerrar filtros">×</button>
            </div>
            <div className="drawer-body">
          <div className="always" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="mapbox">
              <svg viewBox="80 0 460 440" aria-hidden="true" style={{ width: '100%', height: 'auto' }}>
                <path d="M 95 40 C 140 120 150 250 120 430" stroke="#E2D8C9" strokeWidth="18" fill="none" strokeLinecap="round" />
                {RZ.map((z) => {
                  const picked = f.zonas.includes(z.id);
                  const on = !f.zonas.length || picked;
                  return (
                    <g key={z.id} style={{ opacity: on ? 1 : 0.4, transition: 'opacity .3s' }}>
                      <circle cx={z.x} cy={z.y} r={60} fill={ZONE_ART[z.id].bg} stroke={picked ? '#17153B' : '#fff'} strokeWidth={picked ? 3 : 2} />
                      <ZoneShapes id={z.id} x={z.x} y={z.y - 8} />
                    </g>
                  );
                })}
                {base.map((p) => {
                  const ok = listIds.has(p.id);
                  return <circle key={p.id} className="dot" cx={p.x} cy={p.y} r={ok ? 6 : 3.5} fill={ok ? '#FF5B36' : '#CFC5B6'} stroke="#fff" strokeWidth={2} />;
                })}
              </svg>
              {RZ.map((z) => (
                <button
                  key={z.id}
                  className="zbtn"
                  aria-pressed={f.zonas.includes(z.id)}
                  onClick={() => toggleZone(z.id)}
                  style={{ left: `${((z.x - 80) / 460) * 100}%`, top: `${((z.y + 42) / 440) * 100}%` }}
                >
                  {z.name}
                  <span className="n">{zoneCount(z.id)}</span>
                </button>
              ))}
            </div>
            <p className="tiny" style={{ margin: 0 }}>Tocá las zonas. Los puntos verdes son las propiedades que coinciden.</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
            <div className="row">
              <div className="field">
                <span className="lbl">Moneda</span>
                <Seg label="Moneda" options={[['ARS', 'Pesos'], ['USD', 'Dólares']]} value={cur} onChange={pickCur} />
              </div>
              <div className="field">
                <span className="lbl">Tipo</span>
                <div className="tipo-groups">
                  <div className="chips">
                    <button className="chip sq" aria-pressed={f.tipo === 'all'} onClick={() => pickTipo('all')}>Todos</button>
                    {TIPOS.filter((t) => t.group === 'vivienda').map((t) => (
                      <button key={t.id} className="chip sq" aria-pressed={f.tipo === t.id} onClick={() => pickTipo(t.id)}>
                        {t.id === 'Casa' || t.id === 'Quinta' ? <IconHouse size={16} /> : <IconBuilding size={16} />}
                        {t.short}
                      </button>
                    ))}
                  </div>
                  {GROUPS.filter((g) => g.id !== 'vivienda').map((g) => (
                    <div className="chips" key={g.id} style={{ alignItems: 'center' }}>
                      <span className="tiny" style={{ minWidth: 130 }}>{g.name}</span>
                      {TIPOS.filter((t) => t.group === g.id).map((t) => (
                        <button key={t.id} className="chip sq" aria-pressed={f.tipo === t.id} onClick={() => pickTipo(t.id)}>{t.short}</button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <div className="field">
                <label className="lbl" htmlFor="barrio">Barrio</label>
                <select id="barrio" className="select" value={f.barrio} onChange={(e) => set({ barrio: e.target.value })} style={{ minWidth: 210 }}>
                  <option value="">Todos los barrios</option>
                  {visibleZones.flatMap((z) => z.barrios.filter((b) => barrioOn(z.id, b)).map((b) => <option key={b} value={b}>{b} · {z.name}</option>))}
                </select>
              </div>
              {!isT && (!td || td.rooms) && <div className="field">
                <span className="lbl">Somos</span>
                <div className="chips">
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                    <button key={n} className="chip sq" style={{ minWidth: 48, justifyContent: 'center' }} aria-pressed={f.hues === n} onClick={() => set({ hues: n })} aria-label={n ? `Somos ${n}${n === 6 ? ' o más' : ''}` : 'Cualquier cantidad de personas'}>
                      {n === 0 ? 'Todos' : n === 6 ? '6+' : n}
                    </button>
                  ))}
                </div>
              </div>}
              {(!td || td.rooms) && <div className="field">
                <span className="lbl">Dormitorios</span>
                <div className="chips">
                  {[0, 1, 2, 3, 4].map((n) => (
                    <button key={n} className="chip sq" style={{ minWidth: 48, justifyContent: 'center' }} aria-pressed={f.dorm === n} onClick={() => set({ dorm: n })}>
                      {n === 0 ? 'Todos' : n + '+'}
                    </button>
                  ))}
                </div>
              </div>}
            </div>

            {tax.length > 0 && td && (
              <div className="histbox tipo-box">
                <strong style={{ fontSize: 14 }}>Filtros de {td.plural}</strong>
                <div className="row" style={{ gap: 10 }}>
                  {tax.filter((a) => a.type === 'num' && a.unit !== '$').map((a) => (
                    <label className="field" key={a.k}>
                      <span className="lbl">{a.label} mínimo{a.unit ? ` (${a.unit})` : ''}</span>
                      <input className="select" style={{ width: 130 }} inputMode="decimal" defaultValue={f.amin[a.k] ?? ''} placeholder="Cualquiera"
                        onBlur={(e) => { const v = Number(e.target.value.replace(',', '.')); const am = { ...f.amin }; if (v > 0) am[a.k] = v; else delete am[a.k]; set({ amin: am }); }}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                    </label>
                  ))}
                </div>
                <div className="chips">
                  {tax.filter((a) => a.type === 'bool' || a.k === 'riego').map((a) => {
                    const on = f.ax.includes(a.k);
                    return <button key={a.k} className="chip sq" aria-pressed={on} onClick={() => set({ ax: on ? f.ax.filter((x) => x !== a.k) : [...f.ax, a.k] })}>{a.k === 'riego' ? 'Con derecho de riego' : a.label}</button>;
                  })}
                </div>
              </div>
            )}

            <div className="histbox">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>¿Cuánto querés gastar?</strong>
                <span className="small">{rangeLabel}</span>
              </div>
              <div className="hist">
                {counts.map((c, i) => {
                  const a = lo + i * step;
                  const b = a + step;
                  const inR = b >= pmn && a <= pmx;
                  return (
                    <button
                      key={i}
                      style={{ height: `${Math.round(8 + (c / maxC) * 92)}%`, background: c === 0 ? '#EDE5D9' : inR ? '#FF5B36' : '#CFC5B6' }}
                      aria-label={`${c} propiedades entre ${shortC(a, cur)} y ${shortC(b, cur)}`}
                      title={`${c} entre ${shortC(a, cur)} y ${shortC(b, cur)}`}
                      onClick={() => set({ pmin: roundTo(a), pmax: roundTo(b) })}
                    />
                  );
                })}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--muted-2)', gap: 8 }}>
                <span>{shortC(lo, cur)}</span>
                <span>Tocá una barra para elegir ese rango</span>
                <span>{shortC(hi, cur)}</span>
              </div>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <PriceInput label="Desde" value={f.pmin} onCommit={(v) => set({ pmin: v })} />
                <span className="muted">a</span>
                <PriceInput label="Hasta" value={f.pmax} onCommit={(v) => set({ pmax: v })} />
                <span className="tiny">{cur === 'USD' ? 'en dólares' : 'en pesos'}{OP_TXT[f.op].per === '/mes' ? ' por mes' : isT ? ' por noche' : ''}</span>
              </div>
              <p className="tiny" style={{ margin: 0 }}>Escribí el monto completo, ej. {PRICE_EG[f.op][cur]}</p>
              {priceNote && <p className="tiny" role="status" style={{ margin: 0, color: 'var(--ink)', fontWeight: 600 }}>{priceNote}</p>}
            </div>

            <div className="chips" style={{ alignItems: 'center' }}>
              <span className="lbl" style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginRight: 4 }}>Que tenga</span>
              {EXTRAS.map(([k, l]) => {
                const on = f.extras.includes(k);
                return (
                  <button key={k} className="chip sq" aria-pressed={on} onClick={() => set({ extras: on ? f.extras.filter((x) => x !== k) : [...f.extras, k as Extra] })}>
                    {l}
                  </button>
                );
              })}
            </div>
            <div className="chips" style={{ alignItems: 'center' }}>
              <span className="lbl" style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginRight: 4 }}>Orientación</span>
              {ORIENTS.map((o) => {
                const on = f.orient.includes(o);
                return (
                  <button key={o} className="chip sq" aria-pressed={on} onClick={() => set({ orient: on ? f.orient.filter((x) => x !== o) : [...f.orient, o] })}>
                    {o}
                  </button>
                );
              })}
            </div>
            <div className="chips" style={{ alignItems: 'center' }}>
              <span className="lbl" style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)', marginRight: 4 }}>Cerca (menos de 1 km)</span>
              {PLACE_CATS.map((c) => {
                const on = f.near.includes(c.id);
                return (
                  <button key={c.id} className="chip sq" aria-pressed={on} onClick={() => set({ near: on ? f.near.filter((x) => x !== c.id) : [...f.near, c.id] })}>
                    {c.name}
                  </button>
                );
              })}
            </div>
          </div>
            </div>
            <div className="drawer-foot">
              <button className="btn btn-line" onClick={() => set({ ...freshFilters(f.op), region: f.region })}>Limpiar</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => setDrawer(false)}>
                Ver {list.length} {list.length === 1 ? 'propiedad' : 'propiedades'}
              </button>
            </div>
          </aside>
        </div>
      )}

      {alert && <AlertSheet query={filtersToQuery({ ...f, sort: 'rel' })} summary={alertSummary} results={list.length} source={alert} onClose={() => setAlert('')} />}
      <div className="wrap results-layout">
        <section aria-label="Resultados" style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <div>
              <h1 className="display" style={{ margin: 0, fontSize: 28 }} aria-live="polite">
                <span className="counter">{count}</span> {list.length === 1 ? (td ? td.name.toLowerCase() : 'propiedad') : tipoTxt} {opEn} en {where}
              </h1>
              <p className="small" style={{ margin: '4px 0 0' }}>Cada propiedad aparece una sola vez, aunque la publiquen varias inmobiliarias.</p>
            </div>
            <div className="row" style={{ alignItems: 'center', gap: 10 }}>
              <label htmlFor="sort" className="small">Ordenar por</label>
              <select id="sort" className="select" value={f.sort} onChange={(e) => pickSort(e.target.value as Filters['sort'])}>
                <option value="rel">Relevancia (sin pagos)</option>
                <option value="cerca">Más cerca mío</option>
                <option value="new">Más nuevas</option>
                <option value="asc">Menor precio</option>
                <option value="desc">Mayor precio</option>
                <option value="m2">Mejor precio por m²</option>
                <option value="sup">Más grandes (m²)</option>
                <option value="baja">Bajaron de precio</option>
                {(hasViews || f.sort === 'vistas') && <option value="vistas">Más vistas</option>}
                {(hasRatings || f.sort === 'puntaje') && <option value="puntaje">Mejor puntuadas</option>}
              </select>
              <button className="btn btn-primary" data-track="alerta_boton" onClick={() => setAlert('boton')}>Avisame cuando entre algo</button>
              <ColsPicker />
              <ShareButton path={'/buscar?' + filtersToQuery(f)} title={`${list.length} ${tipoTxt} ${opEn} en ${where} · inmoya`} text={`Mirá estas ${tipoTxt} ${opEn} en ${where} que encontré en inmoya`} campaign="busqueda" />
            </div>
          </div>

          {f.sort === 'cerca' && <NearBar near={near} region={f.region} base={base} />}

          <BannerSlot slot="buscar_top" ctx={adCtx} />

          {active.length > 0 && (
            <div className="chips active-chips">
              {active.map((a) => (
                <button key={a.label} onClick={() => set(a.remove)} aria-label={`Quitar filtro ${a.label}`}>
                  {a.label} ×
                </button>
              ))}
            </div>
          )}

          {list.length === 0 ? (
            <div className="al-empty">
              <h2 className="display">Todavía no hay {tipoTxt} así</h2>
              <p>Dejanos tu WhatsApp y te avisamos apenas entre una que coincida. También podés ampliar la búsqueda.</p>
              <div className="row">
                <button className="btn btn-primary" onClick={() => setAlert('sin_resultados')} data-track="alerta_sin_resultados">Avisame cuando aparezca</button>
                <button className="btn btn-line" onClick={() => set({ ...freshFilters(f.op), region: f.region })}>Limpiar filtros</button>
              </div>
            </div>
          ) : (
            <div className="grid-cards">
              {list.slice(0, shown).map((p, i) => {
                const ad = (i + 1) % 9 === 0 && i + 1 < list.length ? inline[((i + 1) / 9 - 1) % Math.max(1, inline.length)] : undefined;
                return (
                  <Fragment key={p.id}>
                    <PropertyCard p={p} cur={cur} rate={rate} onOpen={openFicha} selected={p.id === fichaId} index={i % PER} dist={origin ? (distLabel(distFrom(p, origin)) && distLabel(distFrom(p, origin)) + ' ' + fromTxt) || undefined : undefined} />
                    {ad && <BannerView b={ad} slot="buscar_lista" shape="card" />}
                  </Fragment>
                );
              })}
            </div>
          )}
          {shown < list.length && (
            <button className="btn btn-line" style={{ alignSelf: 'center', minWidth: 240 }} onClick={() => setShown(shown + PER)} data-track="ver_mas">
              Ver {Math.min(PER, list.length - shown)} más · quedan {list.length - shown}
            </button>
          )}
        </section>

        <aside aria-label="Precios de la zona" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!isT && <div className="panel bars" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h2 className="display" style={{ margin: 0, fontSize: 18 }}>Precio promedio del m²</h2>
            <p className="small" style={{ margin: '0 0 8px' }}>
              {isV ? 'Venta' : 'Alquiler mensual'}, en {cur === 'USD' ? 'dólares' : 'pesos'} por m². {dolar ? 'Dólar blue de hoy' : 'Dólar de referencia'}: $ {Math.round(rate).toLocaleString('es-AR')}.
            </p>
            {stats.map(({ z, v }) => (
              <button key={z.id} className="r" onClick={() => toggleZone(z.id)} style={{ border: 'none', background: 'none', padding: 0, textAlign: 'left', fontWeight: f.zonas.includes(z.id) ? 700 : 400 }}>
                <span style={{ width: 92, flexShrink: 0 }}>{z.name}</span>
                <span className="track">
                  <span className="fill" style={{ display: 'block', width: `${Math.round((v / maxV) * 100)}%`, background: f.zonas.includes(z.id) ? 'var(--ink)' : undefined }} />
                </span>
                <span style={{ width: 96, textAlign: 'right', fontWeight: 600 }}>{fmtC(v, cur)}</span>
              </button>
            ))}
          </div>}
          <Link href="/busca-tu-casa" className="pcard" style={{ background: 'var(--ink)', color: '#fff', padding: 20, border: 'none' }} data-track="promo_btc">
            <span className="eyebrow" style={{ color: 'var(--mint)' }}>¿No sabés qué zona elegir?</span>
            <strong className="display" style={{ fontSize: 22, marginTop: 6 }}>Probá Buscá tu casa →</strong>
            <span style={{ fontSize: 14, color: 'var(--soft)', marginTop: 4 }}>Contanos dónde laburás y qué deporte hacés, y te ordenamos todo por match.</span>
          </Link>
          <BannerSlot slot="buscar_lateral" ctx={adCtx} shape="card" />
        </aside>
      </div>

      {ficha && (
        <div className="scrim" onClick={(e) => e.target === e.currentTarget && closeFicha()}>
          <div className="sheet" role="dialog" aria-modal="true">
            <Ficha p={ficha} onClose={closeFicha} initialCur={cur} rate={rate} />
          </div>
        </div>
      )}
    </>
  );
}

function PriceInput({ label, value, onCommit }: { label: string; value: number | null; onCommit: (v: number | null) => void }) {
  const [v, setV] = useState(value == null ? '' : String(value));
  useEffect(() => setV(value == null ? '' : String(value)), [value]);
  const commit = () => {
    const n = v.replace(/\D/g, '');
    const next = n ? Number(n) : null;
    if (next !== value) onCommit(next);
  };
  return (
    <>
      <label className="sr-only" htmlFor={'p' + label}>{label}</label>
      <input
        id={'p' + label}
        className="input"
        inputMode="numeric"
        placeholder={label}
        value={v ? Number(v.replace(/\D/g, '') || 0).toLocaleString('es-AR') : ''}
        onChange={(e) => setV(e.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        style={{ width: 140 }}
      />
    </>
  );
}

/** Temporarios: cuándo llegás, cuántas noches y cuántos son. Filtra por disponibilidad real del calendario. */
function TempBar({ f, set }: { f: Filters; set: (patch: Partial<Filters>) => void }) {
  const [hoy, setHoy] = useState('');
  useEffect(() => { const d = new Date(); setHoy(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`); }, []);
  const noches = f.noches || 2;
  return (
    <div className="tempbar" role="group" aria-label="Fechas del temporario">
      <label className="field">
        <span className="lbl">Llegada</span>
        <input type="date" className="select" min={hoy || undefined} value={f.llegada} onChange={(e) => set({ llegada: e.target.value, noches: f.noches || 2 })} />
      </label>
      <div className="field">
        <span className="lbl">Noches</span>
        <div className="stepper">
          <button type="button" aria-label="Una noche menos" onClick={() => set({ noches: Math.max(1, noches - 1) })}>−</button>
          <b>{noches}</b>
          <button type="button" aria-label="Una noche más" onClick={() => set({ noches: Math.min(60, noches + 1) })}>+</button>
        </div>
      </div>
      <div className="field">
        <span className="lbl">Personas</span>
        <div className="stepper">
          <button type="button" aria-label="Una persona menos" onClick={() => set({ hues: Math.max(0, f.hues - 1) })}>−</button>
          <b>{f.hues || 'Todas'}</b>
          <button type="button" aria-label="Una persona más" onClick={() => set({ hues: Math.min(30, (f.hues || 1) + 1) })}>+</button>
        </div>
      </div>
      <span className="small tempbar-txt">{f.llegada ? `Salida ${addDays(f.llegada, noches).split('-').reverse().slice(0, 2).join('/')} · solo te mostramos las libres` : 'Elegí la llegada y te mostramos solo las que están libres.'}</span>
    </div>
  );
}
