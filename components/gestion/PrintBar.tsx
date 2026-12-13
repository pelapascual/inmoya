'use client';
import Link from 'next/link';

/** Barra de arriba de las hojas para imprimir: no sale en el papel. */
export function PrintBar({ back, hint }: { back: string; hint?: string }) {
  return (
    <div className="gprint-bar">
      <Link href={back} className="btn btn-line sm">← Volver</Link>
      {hint && <span className="small muted">{hint}</span>}
      <button type="button" className="btn btn-primary sm" onClick={() => window.print()}>Imprimir o guardar PDF</button>
    </div>
  );
}
