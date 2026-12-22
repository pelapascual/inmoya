'use client';
import { useState, useTransition } from 'react';
import { saveLogo, saveWatermark } from '@/lib/server/actions/posteo';

const POS = [
  { id: 'br', label: 'Abajo a la derecha' },
  { id: 'bl', label: 'Abajo a la izquierda' },
  { id: 'c', label: 'Al centro (más visible)' },
];

/** Marca de agua en las fotos: logo de inmoya abajo a la derecha y el del negocio abajo a la izquierda.
 *  El negocio solo carga su logo; prender/apagar y mover los logos es cosa del super admin (entrando como el negocio). */
export function WatermarkCard(p: { admin: boolean; on: boolean; pos: string; inmoyaPos: string; inmoyaOn: boolean; logo: string | null }) {
  const [on, setOn] = useState(p.on);
  const [pos, setPos] = useState(p.pos);
  const [ipos, setIpos] = useState(p.inmoyaPos);
  const [logo, setLogo] = useState(p.logo);
  const [msg, setMsg] = useState('');
  const [t, setT] = useState(0);
  const [pending, start] = useTransition();

  const save = (o: boolean, ps: string, ip: string) =>
    start(async () => {
      const r = await saveWatermark(o, ps, ip);
      if (r && 'error' in r) return setMsg(r.error ?? '');
      setT(Date.now());
      setMsg('Listo: las fotos del negocio ya salen así.');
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
    setMsg('Logo guardado: ya sale en tus fotos.');
  }

  return (
    <section className="card wm-card" aria-label="Marca de agua">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0 }}>Marca de agua en tus fotos</h2>
        {p.admin && (
          <label className="switch-row" title="Solo lo ve el super admin">
            <input type="checkbox" checked={on} disabled={pending} onChange={(e) => { setOn(e.target.checked); save(e.target.checked, pos, ipos); }} />
            <span>Logo del negocio {on ? 'prendido' : 'apagado'}</span>
          </label>
        )}
      </div>
      <p className="small muted" style={{ marginTop: 6 }}>
        Todas las fotos llevan el logo de inmoya abajo a la derecha y el tuyo abajo a la izquierda, para que nadie las use sin permiso. Va siempre y en el mismo lugar en todos los avisos. Tus fotos originales no se tocan.
      </p>
      <div className="wm-grid">
        <div className="wm-prev">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/panel/marca?t=${t}`} alt="Vista previa de la marca de agua" />
        </div>
        <div className="wm-opts">
          {p.admin && (
            <>
              <p className="tiny muted" style={{ margin: 0 }}>Super admin: el negocio no ve estas opciones.{p.inmoyaOn ? '' : ' El sello de inmoya está apagado para todos (Todo lo publicado).'}</p>
              <fieldset className="fld">
                <span>Logo del negocio</span>
                {POS.map((o) => (
                  <label key={o.id} className="radio-row">
                    <input type="radio" name="wm-pos" checked={pos === o.id} disabled={pending || !on} onChange={() => { setPos(o.id); save(on, o.id, ipos); }} /> {o.label}
                  </label>
                ))}
              </fieldset>
              <fieldset className="fld">
                <span>Logo de inmoya</span>
                {POS.map((o) => (
                  <label key={o.id} className="radio-row">
                    <input type="radio" name="wm-ipos" checked={ipos === o.id} disabled={pending} onChange={() => { setIpos(o.id); save(on, pos, o.id); }} /> {o.label}
                  </label>
                ))}
              </fieldset>
            </>
          )}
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
            {!logo && <p className="tiny muted" style={{ margin: '4px 0 0' }}>Sin logo, tus fotos salen solo con el logo de inmoya, más chico. Subí el tuyo para que aparezca abajo a la izquierda.</p>}
          </div>
        </div>
      </div>
      {msg && <p className="okmsg" role="status" style={{ marginTop: 10 }}>{msg}</p>}
    </section>
  );
}
