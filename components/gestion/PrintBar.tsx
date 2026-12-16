'use client';
import Link from 'next/link';

/** Barra de arriba de las hojas para imprimir: no sale en el papel. */
export function PrintBar({ back, hint, label = 'Imprimir o guardar PDF' }: { back?: string; hint?: string; label?: string }) {
  return (
    <div className="gprint-bar">
      {back ? <Link href={back} className="btn btn-line sm">← Volver</Link> : <span />}
      {hint && <span className="small muted">{hint}</span>}
      <button type="button" className="btn btn-primary sm" onClick={() => window.print()}>{label}</button>
    </div>
  );
}
