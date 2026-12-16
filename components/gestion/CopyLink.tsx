'use client';
import { useState } from 'react';

export function CopyLink({ url }: { url: string }) {
  const [ok, setOk] = useState(false);
  return (
    <>
      <input className="inp" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Link del inquilino" />
      <button type="button" className="btn btn-line sm" onClick={async () => { try { await navigator.clipboard.writeText(url); setOk(true); setTimeout(() => setOk(false), 2000); } catch {} }}>{ok ? '¡Copiado!' : 'Copiar'}</button>
    </>
  );
}
