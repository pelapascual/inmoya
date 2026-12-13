'use client';
// Calendario de disponibilidad de un temporario. En la ficha muestra libres/ocupados y deja elegir llegada y salida;
// en el panel deja marcar días ocupados a mano.
import { useEffect, useState } from 'react';
import { addDays, isBusyDay, ymd } from '@/lib/temporario';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function TempCalendar({ busy, manual = [], from, to, onPick, onToggle, months = 2 }: {
  busy: [string, string][];
  manual?: string[];
  from?: string;
  to?: string;
  onPick?: (day: string) => void;
  onToggle?: (day: string) => void;
  months?: number;
}) {
  const [today, setToday] = useState('');
  const [off, setOff] = useState(0);
  useEffect(() => setToday(ymd(new Date())), []);
  // Abre en el mes de la llegada elegida.
  useEffect(() => {
    if (!from || !today) return;
    const [ty, tm] = today.split('-').map(Number);
    const [fy, fm] = from.split('-').map(Number);
    setOff(Math.max(0, Math.min(16, (fy - ty) * 12 + fm - tm)));
  }, [from, today]);
  if (!today) return <div className="tcal" style={{ minHeight: 260 }} aria-hidden="true" />;
  const [y0, m0] = today.split('-').map(Number);
  return (
    <div className="tcal">
      <div className="tcal-nav">
        <button type="button" onClick={() => setOff(Math.max(0, off - 1))} disabled={off === 0} aria-label="Mes anterior">‹</button>
        <button type="button" onClick={() => setOff(Math.min(16, off + 1))} aria-label="Mes siguiente">›</button>
      </div>
      <div className="tcal-months">
        {Array.from({ length: months }, (_, k) => {
          const first = new Date(y0, m0 - 1 + off + k, 1);
          const pad = (first.getDay() + 6) % 7;
          const n = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
          return (
            <div key={k} className="tcal-m">
              <strong>{MESES[first.getMonth()]} {first.getFullYear()}</strong>
              <div className="tcal-g">
                {DIAS.map((d, i) => <span key={'h' + i} className="tcal-h">{d}</span>)}
                {Array.from({ length: pad }, (_, i) => <span key={'p' + i} />)}
                {Array.from({ length: n }, (_, i) => {
                  const d = ymd(new Date(first.getFullYear(), first.getMonth(), i + 1));
                  const past = d < today;
                  const occ = isBusyDay(busy, d);
                  const man = manual.includes(d);
                  const sel = from && (d === from || (to && d > from && d < to));
                  const end = to && d === to;
                  const cls = ['tcal-d', past && 'past', occ && 'occ', man && 'man', sel && 'sel', end && 'end'].filter(Boolean).join(' ');
                  const clickable = !past && (onToggle ? !occ || man : onPick && !occ);
                  return (
                    <button key={d} type="button" className={cls} disabled={!clickable && !end}
                      aria-label={`${i + 1} de ${MESES[first.getMonth()]}${occ || man ? ', ocupado' : ', libre'}`}
                      onClick={() => (onToggle ? onToggle(d) : onPick?.(d))}>
                      {i + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div className="tcal-ley small">
        <span><i className="lib" /> Libre</span>
        <span><i className="occ" /> Ocupado</span>
        {onToggle && <span><i className="man" /> Bloqueado por vos</span>}
        {onPick && <span><i className="sel" /> Tus noches</span>}
      </div>
    </div>
  );
}

/** Lista de días sueltos → rangos [d, d+1). */
export const daysToRanges = (days: string[]): [string, string][] => days.map((d) => [d, addDays(d, 1)]);
