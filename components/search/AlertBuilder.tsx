'use client';
import { useMemo, useState } from 'react';
import { ZONES } from '@/lib/data';
import { liveRegions } from '@/lib/geo';
import { TIPOS } from '@/lib/tipos';
import { EXTRAS, filtersToQuery, freshFilters, type Extra } from '@/lib/search';
import type { Op, ZoneId } from '@/lib/types';
import { AlertSheet } from './AlertSheet';

// "Avisame": armar una alerta eligiendo de a uno (operación, tipo, una o varias zonas, dormitorios, precio, extras).
const OPS: [Op, string][] = [['venta', 'Comprar'], ['alquiler', 'Alquilar'], ['temporario', 'Temporario']];
const DORMS = [0, 1, 2, 3, 4];

export function AlertBuilder() {
  const [op, setOp] = useState<Op>('venta');
  const [tipo, setTipo] = useState<string>('all');
  const [zonas, setZonas] = useState<ZoneId[]>([]);
  const [dorm, setDorm] = useState(0);
  const [pmax, setPmax] = useState('');
  const [extras, setExtras] = useState<Extra[]>([]);
  const [open, setOpen] = useState(false);
  const cur = op === 'venta' ? 'USD' : 'ARS';
  const regions = liveRegions();
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x]);

  const { query, summary } = useMemo(() => {
    const f = { ...freshFilters(op), tipo: tipo as never, zonas, dorm, pmax: Number(pmax) || null, extras };
    const t = tipo === 'all' ? 'Propiedad' : TIPOS.find((x) => x.id === tipo)?.name ?? tipo;
    const zn = zonas.length ? zonas.map((z) => ZONES.find((x) => x.id === z)?.name ?? z).join(', ') : 'cualquier zona';
    const opTxt = op === 'venta' ? 'en venta' : op === 'alquiler' ? 'en alquiler' : 'temporario';
    const parts = [`${t} ${opTxt} en ${zn}`, dorm ? `${dorm}+ dorm.` : '', Number(pmax) ? `hasta ${cur === 'USD' ? 'USD' : '$'} ${Number(pmax).toLocaleString('es-AR')}` : '',
      ...extras.map((e) => EXTRAS.find(([k]) => k === e)?.[1].toLowerCase() ?? e)];
    return { query: filtersToQuery({ ...f, sort: 'rel' }), summary: parts.filter(Boolean).join(', ').slice(0, 200) };
  }, [op, tipo, zonas, dorm, pmax, extras, cur]);

  return (
    <section className="avb">
      <div className="avb-step"><b>1. ¿Qué buscás?</b>
        <div className="chips">{OPS.map(([k, l]) => <button type="button" key={k} className={'chip' + (op === k ? ' on' : '')} aria-pressed={op === k} onClick={() => { setOp(k); setPmax(''); }}>{l}</button>)}</div>
      </div>
      <div className="avb-step"><b>2. Tipo</b>
        <div className="chips">
          <button type="button" className={'chip' + (tipo === 'all' ? ' on' : '')} aria-pressed={tipo === 'all'} onClick={() => setTipo('all')}>Cualquiera</button>
          {TIPOS.filter((t) => t.group === 'vivienda' || ['Terreno', 'Local', 'Oficina'].includes(t.id)).map((t) => (
            <button type="button" key={t.id} className={'chip' + (tipo === t.id ? ' on' : '')} aria-pressed={tipo === t.id} onClick={() => setTipo(t.id)}>{t.short}</button>
          ))}
        </div>
      </div>
      <div className="avb-step"><b>3. Zonas <small className="muted">(una o varias; ninguna = todas)</small></b>
        {regions.map((r) => {
          const zs = ZONES.filter((z) => z.region === r.region.slug);
          if (!zs.length) return null;
          return (
            <div key={r.region.slug} className="avb-reg"><span className="small muted">{r.region.name}</span>
              <div className="chips">{zs.map((z) => <button type="button" key={z.id} className={'chip' + (zonas.includes(z.id) ? ' on' : '')} aria-pressed={zonas.includes(z.id)} onClick={() => setZonas((x) => toggle(x, z.id))}>{z.name}</button>)}</div>
            </div>
          );
        })}
      </div>
      <div className="avb-step"><b>4. Dormitorios</b>
        <div className="chips">{DORMS.map((d) => <button type="button" key={d} className={'chip' + (dorm === d ? ' on' : '')} aria-pressed={dorm === d} onClick={() => setDorm(d)}>{d ? `${d}+` : 'Cualquiera'}</button>)}</div>
      </div>
      <div className="avb-step"><b>5. Precio máximo <small className="muted">({cur === 'USD' ? 'dólares' : op === 'temporario' ? 'pesos por noche' : 'pesos por mes'}, opcional)</small></b>
        <input className="input" inputMode="numeric" value={pmax} onChange={(e) => setPmax(e.target.value.replace(/[^\d]/g, ''))} placeholder={cur === 'USD' ? 'Ej: 150000' : op === 'temporario' ? 'Ej: 80000' : 'Ej: 900000'} style={{ maxWidth: 260 }} />
      </div>
      <div className="avb-step"><b>6. Que tenga <small className="muted">(opcional)</small></b>
        <div className="chips">{EXTRAS.filter(([k]) => k !== 'drop').map(([k, l]) => <button type="button" key={k} className={'chip' + (extras.includes(k) ? ' on' : '')} aria-pressed={extras.includes(k)} onClick={() => setExtras((x) => toggle(x, k))}>{l}</button>)}</div>
      </div>
      <div className="avb-go">
        <p className="small"><b>Te avisamos de:</b> {summary}</p>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)} data-track="avisame_crear">🔔 Avisame</button>
          <a className="btn btn-line" href={'/buscar' + query}>Ver lo que hay hoy</a>
        </div>
      </div>
      {open && <AlertSheet query={query} summary={summary} results={0} source="avisame" onClose={() => setOpen(false)} />}
    </section>
  );
}
