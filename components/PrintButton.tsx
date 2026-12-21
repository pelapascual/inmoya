'use client';
export function PrintButton({ label = 'Descargar PDF' }: { label?: string }) {
  return <button type="button" className="acm-btn" onClick={() => window.print()}>⬇ {label}</button>;
}
