'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

/** Subir la foto o el PDF del comprobante de transferencia. */
export function ReceiptForm({ id, again }: { id: number; again?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [file, setFile] = useState('');
  const router = useRouter();
  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const f = fd.get('file');
    if (!(f instanceof File) || !f.size) return setErr('Elegí la captura o el PDF del comprobante.');
    setBusy(true);
    setErr('');
    const r = await fetch('/api/pagos/comprobante', { method: 'POST', body: fd }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setErr((await r?.text().catch(() => '')) || 'No se pudo subir. Probá de nuevo.');
    router.refresh();
  }
  return (
    <form onSubmit={send} className="rcpt">
      <input type="hidden" name="id" value={id} />
      <label className="btn btn-line sm rcpt-file">
        <input type="file" name="file" accept="image/*,application/pdf" onChange={(e) => { setErr(''); setFile(e.target.files?.[0]?.name ?? ''); }} />
        <span>{file ? `✓ ${file.length > 22 ? file.slice(0, 20) + '…' : file}` : again ? 'Cambiar comprobante' : 'Elegir comprobante'}</span>
      </label>
      <input className="inp" name="note" placeholder="Nota (opcional)" maxLength={300} style={{ minHeight: 36, fontSize: 14 }} />
      <button className="btn btn-primary sm" disabled={busy}>{busy ? 'Subiendo…' : 'Enviar'}</button>
      {err && <span className="err" role="alert">{err}</span>}
    </form>
  );
}

export function CopyBtn({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn sm btn-dark" onClick={() => navigator.clipboard?.writeText(text).then(() => { setOk(true); setTimeout(() => setOk(false), 1800); })}>
      {ok ? '¡Copiado!' : label}
    </button>
  );
}
