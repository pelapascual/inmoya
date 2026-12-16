'use client';
import { useState, useTransition } from 'react';
import { saveBoard } from '@/lib/server/actions/board';

// Tablero del super admin: cada caja es un widget que se puede mostrar u ocultar, mover (arrastrando o con flechas)
// y cambiar de tamaño. Lo que armás queda guardado para tu usuario.
export type Size = 's' | 'm' | 'l';
export type Layout = { id: string; size: Size; hidden?: boolean }[];
export type Widget = { id: string; title: string; node: React.ReactNode; def: Size; off?: boolean };

const SIZES: { id: Size; label: string }[] = [{ id: 's', label: 'Chico' }, { id: 'm', label: 'Mediano' }, { id: 'l', label: 'Ancho' }];

export function AdminBoard({ widgets, layout: initial }: { widgets: Widget[]; layout: Layout }) {
  // Suma widgets nuevos que todavía no estaban en lo guardado (al final y visibles).
  const merge = (l: Layout) => [...l.filter((x) => widgets.some((w) => w.id === x.id)), ...widgets.filter((w) => !l.some((x) => x.id === w.id)).map((w) => ({ id: w.id, size: w.def, hidden: !!w.off }))];
  const [layout, setLayout] = useState<Layout>(() => merge(initial));
  const [edit, setEdit] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [pending, start] = useTransition();
  const byId = (id: string) => widgets.find((w) => w.id === id)!;
  const set = (id: string, patch: Partial<Layout[number]>) => setLayout((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const move = (id: string, to: number) => setLayout((l) => {
    const from = l.findIndex((x) => x.id === id);
    if (from < 0 || to < 0 || to >= l.length) return l;
    const c = [...l]; const [it] = c.splice(from, 1); c.splice(to, 0, it); return c;
  });
  const save = () => start(async () => { await saveBoard(JSON.stringify(layout)); setSaved('Guardado'); setEdit(false); setTimeout(() => setSaved(''), 2500); });
  const reset = () => setLayout(widgets.map((w) => ({ id: w.id, size: w.def, hidden: !!w.off })));
  const visible = layout.filter((x) => !x.hidden);
  const hidden = layout.filter((x) => x.hidden && !x.id.startsWith('link:'));
  const hiddenLinks = layout.filter((x) => x.hidden && x.id.startsWith('link:'));
  // Soltar una sección arrastrada desde el menú de la izquierda: la suma como widget en ese lugar.
  const fromMenu = (e: React.DragEvent) => {
    const url = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (!url) return null;
    try { const id = 'link:' + new URL(url, location.href).pathname; return widgets.some((w) => w.id === id) ? id : null; } catch { return null; }
  };
  const isLink = (e: React.DragEvent) => !drag && e.dataTransfer.types.includes('text/uri-list');
  const dropMenu = (e: React.DragEvent, at: number) => {
    const id = fromMenu(e);
    if (!id) return false;
    setEdit(true);
    setLayout((l) => { const c = l.filter((x) => x.id !== id); const it = l.find((x) => x.id === id) ?? { id, size: 's' as Size }; c.splice(Math.min(at, c.length), 0, { ...it, hidden: false }); return c; });
    return true;
  };

  return (
    <>
      <div className="board-bar">
        {edit ? (
          <>
            <span className="small">Arrastrá las cajas para ordenarlas. Elegí el tamaño o tocá ✕ para ocultarlas.</span>
            <button className="btn sm btn-line" onClick={reset} type="button">Volver al original</button>
            <button className="btn sm btn-primary" onClick={save} disabled={pending} type="button">{pending ? 'Guardando…' : 'Guardar tablero'}</button>
          </>
        ) : (
          <>{saved && <span className="small" role="status">✓ {saved}</span>}<button className="btn sm btn-line" onClick={() => setEdit(true)} type="button">✎ Personalizar tablero</button></>
        )}
      </div>
      <p className="tiny muted board-hint">Tip: arrastrá cualquier sección del menú de la izquierda hasta acá para sumarla al tablero.</p>
      {edit && hiddenLinks.length > 0 && (
        <details className="board-tray">
          <summary className="small"><b>Secciones del menú</b> ({hiddenLinks.length}), tocá para sumarlas</summary>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {hiddenLinks.map((x) => <button key={x.id} type="button" className="btn sm btn-line" onClick={() => set(x.id, { hidden: false })}>+ {byId(x.id).title}</button>)}
          </div>
        </details>
      )}
      {edit && hidden.length > 0 && (
        <div className="board-tray">
          <span className="small"><b>Ocultos</b>, tocá para sumarlos:</span>
          {hidden.map((x) => <button key={x.id} type="button" className="btn sm btn-line" onClick={() => set(x.id, { hidden: false })}>+ {byId(x.id).title}</button>)}
        </div>
      )}
      <div
        className={'board' + (edit ? ' editing' : '')}
        onDragOver={(e) => { if (isLink(e)) e.preventDefault(); }}
        onDrop={(e) => { if (isLink(e) && dropMenu(e, layout.length)) e.preventDefault(); }}
      >
        {visible.map((x) => {
          const w = byId(x.id);
          const i = layout.findIndex((y) => y.id === x.id);
          return (
            <div
              key={x.id}
              className={`bw bw-${x.size}` + (drag === x.id ? ' dragging' : '')}
              draggable={edit}
              onDragStart={(e) => { setDrag(x.id); e.dataTransfer.effectAllowed = 'move'; }}
              onDragEnd={() => setDrag(null)}
              onDragOver={(e) => { if ((edit && drag && drag !== x.id) || isLink(e)) { e.preventDefault(); } }}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); if (isLink(e)) { dropMenu(e, i); return; } if (drag && drag !== x.id) move(drag, i); setDrag(null); }}
            >
              {edit && (
                <div className="bw-tools">
                  <span className="bw-grip" aria-hidden="true">⠿</span>
                  <b className="small">{w.title}</b>
                  <span style={{ marginLeft: 'auto', display: 'flex', gap: 4 }}>
                    <button type="button" className="bw-b" onClick={() => move(x.id, i - 1)} aria-label="Mover antes">←</button>
                    <button type="button" className="bw-b" onClick={() => move(x.id, i + 1)} aria-label="Mover después">→</button>
                    <select className="bw-sel" value={x.size} onChange={(e) => set(x.id, { size: e.target.value as Size })} aria-label="Tamaño">
                      {SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                    <button type="button" className="bw-b" onClick={() => set(x.id, { hidden: true })} aria-label={`Ocultar ${w.title}`}>✕</button>
                  </span>
                </div>
              )}
              <div className="bw-body">{w.node}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
