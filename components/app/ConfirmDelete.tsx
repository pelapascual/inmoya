'use client';
import { useState } from 'react';

// Botón "Borrar" en dos pasos: primero pregunta, después borra. Va adentro de un <form>.
export function ConfirmDelete({ label = 'Borrar', ask = '¿Borrar para siempre? No se puede deshacer.', name = 'to', value = 'borrar', small = true }: { label?: string; ask?: string; name?: string; value?: string; small?: boolean }) {
  const [sure, setSure] = useState(false);
  const cls = `btn ${small ? 'sm ' : ''}`;
  if (!sure) return <button type="button" className={cls + 'btn-line del-btn'} onClick={() => setSure(true)} title={label || 'Borrar'} aria-label={label || 'Borrar'}>🗑{label ? ' ' + label : ''}</button>;
  return (
    <span className="del-ask" role="alertdialog" aria-label={ask}>
      <span className="small">{ask}</span>
      <button className={cls + 'btn-danger'} name={name} value={value}>Sí, borrar</button>
      <button type="button" className={cls + 'btn-line'} onClick={() => setSure(false)}>Cancelar</button>
    </span>
  );
}
