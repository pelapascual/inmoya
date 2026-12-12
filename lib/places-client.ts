'use client';
import { useEffect, useState } from 'react';
import { hasReal, setRealSpots, type Spot } from './btc-config';

// Baja una sola vez los lugares reales del servidor y avisa cuando llegaron (para recalcular "cerca de").
let pending: Promise<boolean> | null = null;
export function loadRealSpots() {
  pending ??= fetch('/api/lugares').then((r) => r.json()).then((d: { real: boolean; spots: Record<string, Spot[]> }) => {
    if (d.real) setRealSpots(d.spots);
    return d.real;
  }).catch(() => false);
  return pending;
}
export function useRealSpots(enabled = true) {
  const [real, setReal] = useState(hasReal());
  useEffect(() => {
    if (enabled && !real) loadRealSpots().then((r) => r && setReal(true));
  }, [enabled, real]);
  return real;
}
