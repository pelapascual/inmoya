'use client';
// "Más cerca mío": pide la ubicación al navegador (con permiso) y ordena por distancia.
// La ubicación no va a la URL ni al servidor: queda solo en esta pestaña (sessionStorage),
// así un link compartido nunca lleva dónde está la persona. Si no da permiso, elige una zona.
import { useCallback, useEffect, useState } from 'react';
import { zonesOf } from '@/lib/data';
import { fromMap } from '@/lib/geo-map';
import { distFrom, type Origin } from '@/lib/search';
import { track } from '@/lib/track';
import type { Prop, ZoneId } from '@/lib/types';

const KEY = 'inmoya:desde';
/** Si lo más cercano queda a más de esto, la persona no está en la región: le pedimos que elija una zona. */
const FAR_KM = 60;

export type NearState = 'idle' | 'asking' | 'denied' | 'far' | 'unsupported';

export function useNearMe() {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [state, setState] = useState<NearState>('idle');
  useEffect(() => {
    try {
      const o = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Origin | null;
      if (o && typeof o.lat === 'number' && typeof o.lon === 'number') setOrigin(o);
    } catch {}
  }, []);
  const keep = useCallback((o: Origin | null) => {
    setOrigin(o);
    try {
      if (o) sessionStorage.setItem(KEY, JSON.stringify(o));
      else sessionStorage.removeItem(KEY);
    } catch {}
  }, []);
  /** Pide la ubicación. `base` son las propiedades de la región, para saber si quedó lejos. */
  const ask = useCallback(
    (base: Prop[], done?: () => void) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setState('unsupported');
        done?.();
        return;
      }
      setState('asking');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const o: Origin = { lat: +pos.coords.latitude.toFixed(4), lon: +pos.coords.longitude.toFixed(4), from: 'gps' };
          const nearest = base.reduce((m, p) => Math.min(m, distFrom(p, o)), 99999);
          if (base.length && nearest > FAR_KM) {
            setState('far');
            track('cerca_mio', { r: 'lejos' });
            done?.();
            return;
          }
          keep(o);
          setState('idle');
          track('cerca_mio', { r: 'ok' });
          done?.();
        },
        (err) => {
          setState(err.code === err.PERMISSION_DENIED ? 'denied' : 'unsupported');
          track('cerca_mio', { r: err.code === err.PERMISSION_DENIED ? 'sin_permiso' : 'error' });
          done?.();
        },
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
      );
    },
    [keep],
  );
  const pickZone = useCallback(
    (id: ZoneId, region?: string) => {
      const z = zonesOf(region).find((x) => x.id === id);
      if (!z) return;
      keep({ ...fromMap(z.x, z.y), from: z.id });
      setState('idle');
      track('cerca_mio', { r: 'zona', z: id });
    },
    [keep],
  );
  return { origin, state, ask, pickZone };
}

/** Texto corto de distancia: "a 850 m" o "a 3,2 km". */
export function distLabel(km: number) {
  if (km >= 9999) return '';
  if (km < 1) return `a ${Math.max(100, Math.round((km * 1000) / 50) * 50)} m`;
  return `a ${km.toLocaleString('es-AR', { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

/** Barra debajo del título: de dónde se mide y cómo cambiarlo. */
export function NearBar({ near, region, base }: { near: ReturnType<typeof useNearMe>; region?: string; base: Prop[] }) {
  const { origin, state, ask, pickZone } = near;
  const zones = zonesOf(region);
  const fromZone = origin && origin.from !== 'gps' ? zones.find((z) => z.id === origin.from) : undefined;
  const msg =
    state === 'asking' ? 'Buscando dónde estás… Tu navegador te va a pedir permiso.'
    : state === 'denied' ? 'No nos diste permiso para ver tu ubicación (está bien). Elegí desde qué zona medir:'
    : state === 'far' ? 'Parece que no estás por acá. Elegí desde qué zona medir:'
    : state === 'unsupported' ? 'No pudimos saber dónde estás. Elegí desde qué zona medir:'
    : origin?.from === 'gps' ? 'Ordenadas desde tu ubicación. No la guardamos ni la compartimos.'
    : fromZone ? `Ordenadas desde ${fromZone.name}.`
    : 'Para ordenar por cercanía usamos tu ubicación, solo en este navegador.';
  return (
    <div className="near-bar" role="status" aria-live="polite">
      <span className="near-ic" aria-hidden="true">◎</span>
      <span className="near-msg">{msg}</span>
      <div className="near-act">
        {state !== 'asking' && origin?.from !== 'gps' && (
          <button className="btn btn-line btn-sm" onClick={() => ask(base)}>Usar mi ubicación</button>
        )}
        <label className="sr-only" htmlFor="near-zone">Medir desde la zona</label>
        <select id="near-zone" className="select select-sm" value={fromZone?.id ?? ''} onChange={(e) => e.target.value && pickZone(e.target.value as ZoneId, region)}>
          <option value="">{origin?.from === 'gps' ? 'Medir desde otra zona' : 'Elegir zona'}</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
      </div>
    </div>
  );
}
