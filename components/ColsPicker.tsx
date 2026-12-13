'use client';
import { setCols, useCols, type Cols } from '@/lib/cols';
import { track } from '@/lib/track';

// Botoncitos "Por fila: 3 · 4 · 5" para ver la grilla de propiedades más o menos comprimida.
function Dots({ n }: { n: number }) {
  return (
    <svg width={n * 5 - 1} height="10" viewBox={`0 0 ${n * 5 - 1} 10`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => <rect key={i} x={i * 5} y="0" width="4" height="10" rx="1" fill="currentColor" />)}
    </svg>
  );
}

export function ColsPicker({ className }: { className?: string }) {
  const cols = useCols();
  return (
    <div className={'cols-pick ' + (className || '')} role="group" aria-label="Propiedades por fila">
      <span className="cols-lbl">Por fila</span>
      {(['3', '4', '5'] as Cols[]).map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={cols === c}
          data-c={c}
          title={`${c} por fila`}
          onClick={() => { setCols(c); track('cols', { n: c }); }}
        >
          {/* En el celu solo hay lugar para 1 o 2 por fila: 3 = una, 5 = dos (4 no se ofrece). */}
          <span className="cp-d"><Dots n={Number(c)} /> {c}</span>
          <span className="cp-m"><Dots n={c === '3' ? 1 : 2} /> {c === '3' ? 1 : 2}</span>
        </button>
      ))}
    </div>
  );
}
