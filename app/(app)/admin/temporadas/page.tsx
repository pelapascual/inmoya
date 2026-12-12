import type { Metadata } from 'next';
import { activeSeason, seasonConfig } from '@/lib/server/seasons';
import { saveSeasons } from '@/lib/server/actions/temporadas';
import { DECOS, SEASONS } from '@/lib/seasons';

export const metadata: Metadata = { title: 'Temporadas' };
const fecha = (md: string) => { const [m, d] = md.split('-').map(Number); return `${d}/${m}`; };

export default async function Temporadas({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const ok = (await searchParams).ok;
  const cfg = seasonConfig();
  const now = activeSeason();
  const sel = cfg.mode === 'manual' ? cfg.active! : cfg.mode;
  return (
    <>
      <div className="ap-head">
        <div><h1>Temporadas</h1><p>Vestí el sitio para cada fecha: franja con mensaje, luces, nieve, gorrito en Moya y sellos en las fotos. Los colores de inmoya no cambian.</p></div>
        <a className="btn btn-line" href="/" target="_blank" rel="noopener">Ver el sitio ↗</a>
      </div>
      {ok && <div className="okmsg" role="status">Guardado. El sitio se viste en hasta 5 minutos (o al recargar).</div>}
      <div className="okmsg" style={{ background: 'var(--card)' }}>Ahora: <b>{now ? `${now.emoji} ${now.name}` : 'sin temporada'}</b>{cfg.mode === 'auto' ? ' (automática por fecha)' : cfg.mode === 'manual' ? ' (elegida a mano)' : ' (apagadas)'}</div>
      <form action={saveSeasons} style={{ display: 'grid', gap: 16 }}>
        <section className="card" style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0 }}>¿Qué temporada se ve?</h2>
          <div className="chips">
            <label><input type="radio" name="mode" value="auto" defaultChecked={sel === 'auto'} /><span>Automática según la fecha</span></label>
            {SEASONS.map((s) => <label key={s.id}><input type="radio" name="mode" value={s.id} defaultChecked={sel === s.id} /><span>{s.emoji} {s.name} ya</span></label>)}
            <label><input type="radio" name="mode" value="off" defaultChecked={sel === 'off'} /><span>Ninguna</span></label>
          </div>
        </section>
        <div className="pt-items">
          {SEASONS.map((s0) => {
            const s = { ...s0, ...cfg.edits[s0.id] };
            return (
              <fieldset key={s.id} className="pt-item temp-card" style={{ ['--temp-a' as string]: s.accent, ['--temp-b' as string]: s.accent2 }}>
                <legend>{s.emoji} {s.name} <span className="tiny muted">· {fecha(s.from)} al {fecha(s.to)}</span></legend>
                <div className="temp-prev"><span>{s.emoji}</span> {s.bar} {s.cta && <b>{s.cta} →</b>}</div>
                <label className="fld"><span>Mensaje de la franja</span><input className="inp" name={`${s.id}_bar`} defaultValue={s.bar} maxLength={140} /></label>
                <div className="halves">
                  <label className="fld"><span>Botón</span><input className="inp" name={`${s.id}_cta`} defaultValue={s.cta} maxLength={30} /></label>
                  <label className="fld"><span>Link</span><input className="inp" name={`${s.id}_link`} defaultValue={s.link} maxLength={300} /></label>
                </div>
                <div className="chips">{DECOS.map(([k, l, help]) => <label key={k} title={help}><input type="checkbox" name={`${s.id}_decos`} value={k} defaultChecked={s.decos.includes(k)} /><span>{l}</span></label>)}</div>
              </fieldset>
            );
          })}
        </div>
        <div className="pt-save"><button className="btn btn-primary">Guardar temporadas</button></div>
      </form>
    </>
  );
}
