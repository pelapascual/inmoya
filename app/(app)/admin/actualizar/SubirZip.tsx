'use client';
import { useRef, useState } from 'react';

/** Subir un zip del sitio a mano (alternativa a GitHub). Muestra el avance de la subida. */
export function SubirZip({ disabled }: { disabled: boolean }) {
  const inp = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState('');
  const [name, setName] = useState('');

  const subir = () => {
    const f = inp.current?.files?.[0];
    if (!f) return setErr('Elegí el archivo .zip primero.');
    if (!/\.zip$/i.test(f.name)) return setErr('Tiene que ser un archivo .zip.');
    if (f.size > 200 * 1024 * 1024) return setErr('El zip es demasiado grande (máximo 200 MB).');
    setErr('');
    setPct(0);
    const x = new XMLHttpRequest();
    x.open('POST', '/api/admin/subir-zip');
    x.setRequestHeader('x-archivo', encodeURIComponent(f.name));
    x.upload.onprogress = (e) => e.lengthComputable && setPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      let r: { ok?: boolean; error?: string } = {};
      try { r = JSON.parse(x.responseText); } catch {}
      if (x.status === 200 && r.ok) location.replace('/admin/actualizar?ok=instalando');
      else { setPct(null); setErr(r.error || 'No se pudo subir el archivo.'); }
    };
    x.onerror = () => { setPct(null); setErr('Se cortó la conexión. Probá de nuevo.'); };
    x.send(f);
  };

  return (
    <div className="card upd-zip">
      <div>
        <b>Subir un zip del sitio</b>
        <p className="muted" style={{ margin: '4px 0 0' }}>El mismo archivo inmoya-cpanel.zip de siempre. Se revisa antes de instalar, nunca toca tus datos y queda la versión anterior para volver atrás.</p>
      </div>
      <div className="upd-zip-row">
        <label className="btn btn-line upd-file">
          <input ref={inp} type="file" accept=".zip,application/zip" onChange={(e) => { setName(e.target.files?.[0]?.name || ''); setErr(''); }} disabled={disabled || pct !== null} />
          {name || 'Elegir archivo .zip'}
        </label>
        <button className="btn btn-dark" onClick={subir} disabled={disabled || pct !== null || !name}>{pct !== null ? `Subiendo… ${pct} %` : 'Subir e instalar'}</button>
      </div>
      {pct !== null && <div className="upd-bar"><span style={{ width: pct + '%' }} /></div>}
      {err && <div className="err">{err}</div>}
    </div>
  );
}
