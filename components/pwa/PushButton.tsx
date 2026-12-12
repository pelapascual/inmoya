'use client';
import { useEffect, useState } from 'react';
import { disablePush, enablePush, pushState, type PushState } from '@/lib/push-client';
import { openInstall } from './InstallApp';

const MSG: Record<PushState, string> = {
  nosoporta: 'Este navegador no permite notificaciones.',
  ios: 'En iPhone, primero instalá la app (Compartir → Agregar a inicio) y activalas desde ahí.',
  bloqueado: 'Las notificaciones están bloqueadas para inmoya. Activalas desde el candadito de la barra de direcciones.',
  apagado: '',
  activo: 'Notificaciones activadas en este dispositivo.',
};

/** Botón para activar las notificaciones push en este celu o compu. */
export function PushButton({ kind = 'cliente', className = 'btn btn-line', label = 'Activar notificaciones', compact }: { kind?: 'cliente' | 'negocio'; className?: string; label?: string; compact?: boolean }) {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { pushState().then(setSt).catch(() => setSt('nosoporta')); }, []);
  if (!st || (compact && st === 'nosoporta')) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      if (st === 'activo') { await disablePush(); setSt('apagado'); }
      else setSt(await enablePush(kind));
    } finally { setBusy(false); }
  };
  return (
    <span className="push-btn">
      {st === 'ios' ? (
        <button type="button" className={className} onClick={() => openInstall()}>{label}</button>
      ) : st !== 'nosoporta' && st !== 'bloqueado' && (
        <button type="button" className={className} onClick={toggle} disabled={busy} aria-pressed={st === 'activo'} data-track="push_toggle" data-label={st}>
          {st === 'activo' ? '🔔 Notificaciones activadas' : `🔔 ${label}`}
        </button>
      )}
      {!compact && MSG[st] && st !== 'activo' && <small className="push-msg">{MSG[st]}</small>}
    </span>
  );
}
