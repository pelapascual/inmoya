'use client';
import { useState } from 'react';

/** Botón para elegir un archivo (foto o PDF) que muestra el nombre elegido. */
export function FilePick({ name, label, required, accept = "image/*,application/pdf" }: { name: string; label: string; required?: boolean; accept?: string }) {
  const [file, setFile] = useState('');
  return (
    <label className="btn btn-line sm rcpt-file" title={file || label}>
      <input type="file" name={name} accept={accept} required={required} onChange={(e) => setFile(e.target.files?.[0]?.name ?? '')} />
      <span>{file ? `✓ ${file.length > 18 ? file.slice(0, 16) + '…' : file}` : label}</span>
    </label>
  );
}
