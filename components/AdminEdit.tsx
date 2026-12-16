'use client';
import { useEffect, useState } from 'react';

/**
 * Botón "Editar" en la ficha pública, solo para el super admin. La ficha se sirve desde caché igual para todos,
 * así que preguntamos en el navegador si quien mira es super admin.
 */
export function AdminEdit({ id }: { id: number }) {
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    fetch('/api/yo').then((r) => (r.ok ? r.json() : null)).then((d) => setAdmin(Boolean(d?.admin))).catch(() => {});
  }, []);
  if (!admin) return null;
  return (
    <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
      <a href={`/admin/propiedades/${id}`} className="btn btn-primary">✏️ Editar esta propiedad (super admin)</a>
    </div>
  );
}
