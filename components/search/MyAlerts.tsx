'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ShareButton } from '../ShareButton';
import { PushButton } from '../pwa/PushButton';

type A = { token: string; summary: string; query: string; status: string; created_at: number; matches: { id: number; name: string }[] };

const read = (): string[] => {
  try { return JSON.parse(localStorage.getItem('iy_alerts') || '[]'); } catch { return []; }
};

export function MyAlerts() {
  const [list, setList] = useState<A[] | null>(null);
  async function load(baja?: string) {
    const r = await fetch('/api/alertas/mias', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tokens: read(), baja }) }).catch(() => null);
    setList(r?.ok ? await r.json() : []);
  }
  useEffect(() => { load(); }, []);
  if (!list) return <p className="small">Cargando…</p>;
  if (!list.length)
    return (
      <div className="al-empty">
        <h2 className="display">Todavía no armaste ninguna</h2>
        <p>Buscá lo que querés y tocá “Avisame cuando entre algo”. Te escribimos apenas aparezca.</p>
        <div className="row"><Link href="/buscar" className="btn btn-primary">Ir al buscador</Link></div>
      </div>
    );
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <PushButton className="btn btn-line" label="Avisame también por notificación" />
      {list.map((a) => (
        <div key={a.token} className="al-empty" style={{ opacity: a.status === 'activa' ? 1 : 0.6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
            <h2 className="display" style={{ fontSize: 19 }}>{a.summary}</h2>
            <span className="small">{a.status === 'activa' ? 'Activa' : 'Cancelada'} · desde el {new Date(a.created_at).toLocaleDateString('es-AR')}</span>
          </div>
          {a.matches.length ? (
            <ul style={{ margin: 0, paddingLeft: 18 }}>{a.matches.map((m) => <li key={m.id}><Link href={`/propiedad/${m.id}`}>{m.name}</Link></li>)}</ul>
          ) : <p>Todavía no entró nada así. Te avisamos.</p>}
          <div className="row">
            <Link href={'/buscar?' + a.query} className="btn btn-line">Ver la búsqueda</Link>
            <ShareButton path={'/buscar?' + a.query} title={`${a.summary} · inmoya`} text={`Mirá esta búsqueda en inmoya: ${a.summary}`} campaign="busqueda_guardada" />
            {a.status === 'activa' && <button className="btn btn-line" onClick={() => load(a.token)}>Cancelar alerta</button>}
          </div>
        </div>
      ))}
    </div>
  );
}
