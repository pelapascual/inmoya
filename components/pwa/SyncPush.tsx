'use client';
import { useEffect } from 'react';
import { syncPush } from '@/lib/push-client';

/** Si este dispositivo ya tenía las notificaciones prendidas desde antes de entrar, las asocia a la cuenta. */
export function SyncPush() {
  useEffect(() => { syncPush(); }, []);
  return null;
}
