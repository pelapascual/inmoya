'use client';
// Campanita chiquita en la barra de arriba: activa o apaga las notificaciones en este celu o compu.
import { useEffect, useState } from 'react';
import { disablePush, enablePush, pushState, type PushState } from '@/lib/push-client';
import { IconBell } from '../Icons';
import { openInstall } from './InstallApp';

const TIP: Record<PushState, string> = {
  nosoporta: '',
  ios: 'Notificaciones: en iPhone, primero instalá la app',
  bloqueado: 'Notificaciones bloqueadas: activalas desde el candadito de la barra de direcciones',
  apagado: 'Activar notificaciones',
  activo: 'Notificaciones activadas (tocá para apagarlas)',
};

export function HeaderBell() {
  const [st, setSt] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(false);
  useEffect(() => { pushState().then(setSt).catch(() => setSt('nosoporta')); }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(false), 4000);
    return () => clearTimeout(t);
  }, [note]);
  if (!st || st === 'nosoporta') return null;
  const click = async () => {
    if (st === 'ios') return openInstall();
    if (st === 'bloqueado') return setNote(true);
    setBusy(true);
    try {
      if (st === 'activo') { await disablePush(); setSt('apagado'); }
      else { const s = await enablePush('cliente'); setSt(s); if (s !== 'activo') setNote(true); }
    } finally { setBusy(false); }
  };
  return (
    <span className="hdr-bell-w">
      <button type="button" className={'hdr-bell' + (st === 'activo' ? ' on' : '')} onClick={click} disabled={busy} aria-label={TIP[st]} title={TIP[st]} aria-pressed={st === 'activo'} data-track="push_toggle" data-label={'hdr_' + st}>
        <IconBell size={16} />
      </button>
      {note && <span className="hdr-bell-note" role="status">{TIP[st]}</span>}
    </span>
  );
}
