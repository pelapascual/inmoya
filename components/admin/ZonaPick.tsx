import { ZONES, zoneName } from '@/lib/data';
import { regionName } from '@/lib/geo';
import type { ZoneId } from '@/lib/types';

/** "a,b" (o lo que venga en ?zona=) → solo ids de zonas que existen. */
export const zonasOf = (v?: string) => (v ?? '').split(',').filter((z) => ZONES.some((x) => x.id === z));

/** Nombre de una zona, o el id tal cual si ya no existe. */
export const zonaName = (z: string) => { try { return zoneName(z as ZoneId); } catch { return z; } };

/** Zonas con tildes, agrupadas por región. Sin JS: <details> + checkboxes. */
export function ZonaPick({ sel }: { sel: string[] }) {
  const regs = [...new Set(ZONES.map((z) => z.region))];
  return (
    <details className="pub-multi">
      <summary className="inp">{sel.length ? (sel.length === 1 ? zonaName(sel[0]) : `${sel.length} zonas`) : 'Todas las zonas'}</summary>
      <div className="pub-multi-box">
        {regs.map((r) => (
          <fieldset key={r}><legend>{regionName(r)}</legend>
            {ZONES.filter((z) => z.region === r).map((z) => <label key={z.id}><input type="checkbox" name="zona" value={z.id} defaultChecked={sel.includes(z.id)} /> {z.name}</label>)}
          </fieldset>
        ))}
        <p className="tiny muted">Tildá una, varias o ninguna (= todas) y tocá Filtrar.</p>
      </div>
    </details>
  );
}
