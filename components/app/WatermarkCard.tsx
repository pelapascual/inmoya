'use client';
import { useState, useTransition } from 'react';
import { saveLogo, saveWatermark } from '@/lib/server/actions/posteo';

const POS = [
  { id: 'br', label: 'Abajo a la derecha' },
  { id: 'bl', label: 'Abajo a la izquierda' },
  { id: 'c', label: 'Al centro (más visible)' },
];

/** Marca de agua en las fotos: logo de inmoya + logo del negocio. Las fotos originales no se tocan. */
export function WatermarkCard(p: { on: boolean; pos: string; logo: string | null }) {
  const [on, setOn] = useState(p.on);
  const [pos, setPos] = useState(p.pos);
  const [logo, setLogo] = useState(p.logo);
  const [msg, setMsg] = useState('');
  const [t, setT] = useState(0);
  const [pending, start] = useTransition();

  const save = (o: boolean, ps: string) =>
    start(async () => {
      await saveWatermark(o, ps);
      setMsg(o ? 'Listo: tus fotos ya salen con la marca.' : 'Listo: tus fotos salen sin marca.');
    });

  async function upload(f?: File) {
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f, f.name);
    setMsg('Subiendo logo…');
    const r = await fetch('/api/panel/photo', { method: 'POST', body: fd }).catch(() => null);
    if (!r?.ok) return setMsg(r ? await r.text() : 'No se pudo subir. Revisá la conexión.');
    const { url } = await r.json();
    await saveLogo(url);
    setLogo(url);
    setT(Date.now());
    setMsg('Logo guardado');
  }

  return (
    <section className="card wm-card" aria-label="Marca de agua">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Marca de agua en tus fotos</h2>
        <label className="switch-row">
          <input type="checkbox" checked={on} disabled={pending} onChange={(e) => { setOn(e.target.checked); save(e.target.checked, pos); }} />
          <span>{on ? 'Prendida' : 'Apagada'}</span>
        </label>
      </div>
      <p className="small muted" style={{ marginTop: 6 }}>
        Pone el logo de inmoya y el tuyo en una pastilla transparente sobre cada foto, para que nadie las use sin permiso. Tus fotos originales no se tocan: si la apagás, vuelven a verse limpias.
      </p>
      <div className="wm-grid">
        <div className="wm-prev">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/panel/marca?pos=${pos}&t=${t}`} alt="Vista previa de la marca de agua" />
        </div>
        <div className="wm-opts">
          <fieldset className="fld">
            <span>Dónde va</span>
            {POS.map((o) => (
              <label key={o.id} className="radio-row">
                <input type="radio" name="wm-pos" checked={pos === o.id} disabled={pending} onChange={() => { setPos(o.id); if (on) save(on, o.id); }} /> {o.label}
              </label>
            ))}
          </fieldset>
          <div className="fld">
            <span>Tu logo</span>
            <div className="row" style={{ gap: 8 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {logo && <img src={logo + '-800.webp'} alt="Logo" className="wm-logo" />}
              <label className="btn sm btn-line" style={{ cursor: 'pointer' }}>
                {logo ? 'Cambiar logo' : 'Subir logo'}
                <input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
              </label>
            </div>
            {!logo && <p className="tiny muted" style={{ margin: '4px 0 0' }}>Sin logo usamos el nombre de tu negocio.</p>}
          </div>
        </div>
      </div>
      {msg && <p className="okmsg" role="status" style={{ marginTop: 10 }}>{msg}</p>}
    </section>
  );
}
