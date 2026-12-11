'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { LIVE } from './data';
import type { Prop } from './types';

// Trae una sola vez las propiedades reales publicadas por los negocios y las suma a las de ejemplo.
let version = 0;
let started = false;
const subs = new Set<() => void>();

function load() {
  if (started) return;
  started = true;
  fetch('/api/listings')
    .then((r) => (r.ok ? r.json() : []))
    .then((xs: Prop[]) => {
      if (!Array.isArray(xs) || !xs.length) return;
      LIVE.splice(0, LIVE.length, ...xs);
      version++;
      subs.forEach((f) => f());
    })
    .catch(() => {});
}

export function useLive() {
  useEffect(load, []);
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => version,
    () => 0,
  );
}
