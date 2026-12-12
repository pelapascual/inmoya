'use client';
import { useEffect, useRef, useState } from 'react';
import { track } from '@/lib/track';
import { openInstall } from '@/components/pwa/InstallApp';
import { PushButton } from '../pwa/PushButton';
import { syncPush } from '@/lib/push-client';

/** Formulario corto para dejar una alerta de búsqueda. */
export function AlertSheet({ query, summary, results, source, onClose }: { query: string; summary: string; results: number; source: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    track('alerta_abierta', { source, results });
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, source, results]);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    let sid = '';
    try { sid = sessionStorage.getItem('iy_sid') || ''; } catch {}
    setBusy(true);
    setErr('');
    const r = await fetch('/api/alertas', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(fd), consent: fd.get('consent') === 'on', query, summary, results, source, sid }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr((await r?.text().catch(() => '')) || 'No se pudo guardar. Probá de nuevo.');
    const { token } = (await r.json().catch(() => ({}))) as { token?: string };
    try {
      const mine: string[] = JSON.parse(localStorage.getItem('iy_alerts') || '[]');
      if (token && !mine.includes(token)) localStorage.setItem('iy_alerts', JSON.stringify([token, ...mine].slice(0, 30)));
    } catch {}
    try { localStorage.setItem('iy_alert_contact', JSON.stringify({ name: fd.get('name'), whatsapp: fd.get('whatsapp'), email: fd.get('email') })); } catch {}
    syncPush();
    setDone(true);
  }

  let saved: { name?: string; whatsapp?: string; email?: string } = {};
  try { saved = JSON.parse(localStorage.getItem('iy_alert_contact') || '{}'); } catch {}

  return (
    <div className="al-scrim" onClick={onClose}>
      <div className="al-sheet" role="dialog" aria-modal="true" aria-labelledby="al-t" onClick={(e) => e.stopPropagation()}>
        <button className="al-x" onClick={onClose} aria-label="Cerrar">×</button>
        {done ? (
          <div className="al-done">
            <div className="al-ok" aria-hidden="true">✓</div>
            <h2 id="al-t">¡Listo! Te avisamos</h2>
            <p>Apenas entre <b>{summary.toLowerCase()}</b>, te escribimos. La ves en <a href="/mis-alertas">Mis alertas</a> y te das de baja cuando quieras.</p>
            <div className="al-row">
              <PushButton className="btn btn-line" label="Avisame al celu" compact />
              <button className="btn btn-line" onClick={() => openInstall()}>Instalar la app</button>
              <button className="btn btn-primary" onClick={onClose}>Seguir buscando</button>
            </div>
          </div>
        ) : (
          <form onSubmit={send}>
            <span className="al-kick">{results ? 'Alerta de búsqueda' : 'Todavía no hay, pero puede entrar'}</span>
            <h2 id="al-t">Avisame cuando aparezca</h2>
            <p className="al-q">{summary}</p>
            <label className="al-f"><span>Tu nombre</span><input ref={first} className="input" name="name" autoComplete="given-name" defaultValue={saved.name || ''} maxLength={80} /></label>
            <label className="al-f"><span>WhatsApp</span><input className="input" name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" placeholder="261 555 1234" defaultValue={saved.whatsapp || ''} /></label>
            <label className="al-f"><span>o email</span><input className="input" name="email" type="email" autoComplete="email" defaultValue={saved.email || ''} /></label>
            <input name="website" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
            <label className="al-c"><input type="checkbox" name="consent" required /> <span>Acepto que inmoya me escriba solo por esta búsqueda. Me doy de baja cuando quiera.</span></label>
            {err && <p className="al-err" role="alert">{err}</p>}
            <button className="btn btn-primary al-go" disabled={busy}>{busy ? 'Guardando…' : 'Crear alerta'}</button>
          </form>
        )}
      </div>
    </div>
  );
}
