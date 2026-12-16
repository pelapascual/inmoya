'use client';
import { useEffect, useRef, useState } from 'react';
import { track } from '@/lib/track';

/* ——— Audio: Moya escucha. Usa el dictado del propio navegador (gratis, sin servicios pagos). ——— */
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };
const recCtor = (): (new () => Rec) | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

export function Mic({ onText, onFail }: { onText: (t: string, final: boolean) => void; onFail: (why: string) => void }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  const said = useRef('');
  useEffect(() => () => rec.current?.abort(), []);
  const toggle = () => {
    if (on) return rec.current?.stop();
    const C = recCtor();
    if (!C) {
      onFail('Este navegador no me deja escucharte. Probá con el micrófono del teclado de tu celu (el 🎤 al lado de la barra espaciadora) o abrime desde Chrome o Safari.');
      track('ya_audio', { ok: false, why: 'sin_soporte' });
      return;
    }
    const r = new C();
    r.lang = 'es-AR';
    r.interimResults = true;
    r.continuous = false;
    said.current = '';
    r.onresult = (e) => {
      const t = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim();
      said.current = t;
      onText(t, false);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') onFail('Necesito permiso para usar el micrófono. Tocá el candadito de la barra de direcciones y permitilo, y probá de nuevo.');
      else if (e.error === 'no-speech') onFail('No te escuché. Tocá el micrófono y hablame cerquita.');
      else if (e.error !== 'aborted') onFail('No pude escucharte bien. Probá de nuevo o escribime.');
      track('ya_audio', { ok: false, why: e.error });
    };
    r.onend = () => {
      setOn(false);
      rec.current = null;
      if (said.current) {
        track('ya_audio', { ok: true });
        onText(said.current, true);
      }
    };
    rec.current = r;
    try {
      r.start();
      setOn(true);
    } catch {
      onFail('No pude prender el micrófono. Probá de nuevo o escribime.');
    }
  };
  return (
    <button type="button" className={'ya-mic' + (on ? ' on' : '')} onClick={toggle} aria-pressed={on} aria-label={on ? 'Dejar de grabar y mandar' : 'Hablarle a Moya (mandar audio)'} title={on ? 'Te escucho… tocá para mandar' : 'Mandame un audio'}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" /></svg>
    </button>
  );
}
