'use client';
import { useState } from 'react';

export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn sm btn-line"
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => {
          setOk(true);
          setTimeout(() => setOk(false), 1800);
        })
      }
    >
      {ok ? '¡Copiado!' : label}
    </button>
  );
}
