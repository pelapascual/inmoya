'use client';
import { useEffect, useRef, useState } from 'react';
import { closeAsk, onAsk, setWatchToken, watchToken, type Similar } from '@/lib/watch-client';
import { toggleFav, useFavs } from '@/lib/favs';
import { openInstall } from '@/components/pwa/InstallApp';
import { track } from '@/lib/track';

/** "¿Te avisamos si baja?": aparece al guardar un favorito o al tocar "Avisame si baja de precio". */
export function WatchHost() {
  const [a, setA] = useState<{ listing: number; reason: 'fav' | 'boton'; similar?: Similar } | null>(null);
  useEffect(() => onAsk(setA), []);
  if (!a) return null;
  return <WatchSheet key={a.listing} listing={a.listing} reason={a.reason} similar={a.similar} />;
}

function WatchSheet({ listing, reason, similar }: { listing: number; reason: 'fav' | 'boton'; similar?: Similar }) {
  const [alsoSim, setAlsoSim] = useState(true);
  const favs = useFavs();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  const known = Boolean(watchToken());
  useEffect(() => {
    track('aviso_baja_abierto', { reason }, listing);
    if (!known) first.current?.focus();
    const k = (e: KeyboardEvent) => e.key === 'Escape' && no();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function no() {
    try { sessionStorage.setItem('iy_watch_no', '1'); } catch {}
    closeAsk();
  }
  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setErr('');
    const r = await fetch('/api/favoritos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, listing, token: watchToken(), ...(similar && alsoSim ? { similar } : {}) }) }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr((await r?.text().catch(() => '')) || 'No se pudo guardar. Probá de nuevo.');
    const { token } = (await r.json().catch(() => ({}))) as { token?: string };
    if (token) setWatchToken(token);
    if (!favs.includes(listing)) toggleFav(listing);
    track('aviso_baja_creado', { reason }, listing);
    setDone(true);
  }
  // Si ya dejó sus datos antes, con un toque alcanza.
  useEffect(() => { if (known && reason === 'boton' && !similar) send({}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  let saved: { name?: string; whatsapp?: string; email?: string } = {};
  try { saved = JSON.parse(localStorage.getItem('iy_alert_contact') || '{}'); } catch {}

  return (
    <div className="al-scrim" onClick={no}>
      <div className="al-sheet" role="dialog" aria-modal="true" aria-labelledby="wt-t" onClick={(e) => e.stopPropagation()}>
        <button className="al-x" onClick={no} aria-label="Cerrar">×</button>
        {done ? (
          <div className="al-done">
            <div className="al-ok" aria-hidden="true">♥</div>
            <h2 id="wt-t">Listo, la seguimos por vos</h2>
            <p>Si baja de precio, se reserva o vuelve a estar, te avisamos{similar && alsoSim ? '. Y también cuando publiquen parecidas' : ''}. Tus favoritos y avisos están en <a href="/mis-alertas">Mis alertas</a>.</p>
            <p className="small" style={{ margin: 0 }}>Con la app te llega al instante, como notificación.</p>
            <div className="al-row">
              <button className="btn btn-primary" onClick={() => { closeAsk(); openInstall(); }}>Instalar la app</button>
              <button className="btn btn-line" onClick={closeAsk}>Seguir mirando</button>
            </div>
          </div>
        ) : known && reason === 'boton' && !similar ? (
          <div className="al-done"><p>Guardando…</p></div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); send({ ...Object.fromEntries(fd), consent: fd.get('consent') === 'on' }); }}>
            <span className="al-kick">{reason === 'fav' ? 'Guardada en favoritos ♥' : 'Avisame si baja'}</span>
            <h2 id="wt-t">¿Te avisamos si baja de precio?</h2>
            <p className="al-q">También si se reserva o vuelve a estar disponible. Sin crear cuenta.</p>
            {similar && <label className="al-c al-sim"><input type="checkbox" checked={alsoSim} onChange={(e) => setAlsoSim(e.target.checked)} /> <span><b>También avisame cuando publiquen parecidas</b><br /><small>{similar.summary.replace(', parecida a la que viste', '')}</small></span></label>}
            {!known && <>
            <label className="al-f"><span>Tu nombre</span><input ref={first} className="input" name="name" autoComplete="given-name" defaultValue={saved.name || ''} maxLength={80} /></label>
            <label className="al-f"><span>WhatsApp</span><input className="input" name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" placeholder="261 555 1234" defaultValue={saved.whatsapp || ''} /></label>
            <label className="al-f"><span>o email</span><input className="input" name="email" type="email" autoComplete="email" defaultValue={saved.email || ''} /></label>
            <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <label className="al-c"><input type="checkbox" name="consent" required /> <span>Acepto que inmoya me escriba solo por mis favoritos y alertas. Me doy de baja cuando quiera.</span></label>
            </>}
            {err && <p className="al-err" role="alert">{err}</p>}
            <div className="al-row">
              <button type="button" className="btn btn-line" onClick={no}>{reason === 'fav' ? 'No, solo guardar' : 'Ahora no'}</button>
              <button className="btn btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Avisame'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
