'use client';
// Saludo chiquito arriba de la portada: "Buenos días, Ana". Usa la hora del dispositivo
// (igual que el cielo) y el nombre si lo sabemos: sesión abierta o el que dejó en una alerta.
import { useEffect, useState } from 'react';

function saludo(h: number) {
  if (h >= 6 && h < 12) return { txt: 'Buenos días', ico: '☀️' };
  if (h >= 12 && h < 20) return { txt: 'Buenas tardes', ico: h >= 18 ? '🌇' : '🌤️' };
  return { txt: 'Buenas noches', ico: '🌙' };
}

const primerNombre = (v: unknown) => (typeof v === 'string' ? v.trim().split(/\s+/)[0]?.slice(0, 24) || null : null);

export function Saludo() {
  const [s, setS] = useState<{ txt: string; ico: string } | null>(null);
  const [nombre, setNombre] = useState<string | null>(null);

  useEffect(() => {
    setS(saludo(new Date().getHours()));
    let local: string | null = null;
    try { local = primerNombre(JSON.parse(localStorage.getItem('iy_alert_contact') || '{}').name); } catch {}
    if (local) { setNombre(local); return; }
    fetch('/api/yo').then((r) => (r.ok ? r.json() : null)).then((d) => setNombre(primerNombre(d?.nombre))).catch(() => {});
  }, []);

  if (!s) return <p className="saludo" aria-hidden="true">&nbsp;</p>;
  return (
    <p className="saludo">
      <span aria-hidden="true">{s.ico}</span> {s.txt}{nombre ? `, ${nombre}` : ''}
    </p>
  );
}
