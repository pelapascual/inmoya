import { useSyncExternalStore } from 'react';
import { COLS_KEY } from './prefs';

// Cuántas propiedades por fila quiere ver la persona (3, 4 o 5). Se guarda en el dispositivo
// y se aplica como <html data-cols="N">; el CSS de .grid-cards hace el resto.
// Sin elegir, cada grilla usa su ancho de siempre. En pantallas chicas entran las que quepan.
export type Cols = '3' | '4' | '5';
const OPTS: Cols[] = ['3', '4', '5'];

const subs = new Set<() => void>();
function read(): Cols | null {
  const c = document.documentElement.dataset.cols;
  return OPTS.includes(c as Cols) ? (c as Cols) : null;
}
export function setCols(c: Cols) {
  document.documentElement.dataset.cols = c;
  try { localStorage.setItem(COLS_KEY, c); } catch {}
  subs.forEach((f) => f());
}
export function useCols() {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    read,
    () => null,
  );
}
