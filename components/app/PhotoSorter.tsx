'use client';
import { useRef, useState } from 'react';
import { ESPACIOS, MAX_PORTADA, coversFirst, espacioName, type EspacioId, type PhotoMeta } from '@/lib/gallery';

// Fotos del aviso: se ordenan arrastrando (mouse o dedo, con el mismo gesto) y se agrupan por espacio.
// Arrastre propio con pointer events: anda igual en compu, celu y tablet, sin librerías.
// En el celu se arrastra desde la manija ⠿ para no pelear con el scroll de la página.

type Meta = Record<string, PhotoMeta>;
const MULTI: EspacioId[] = ['dormitorio', 'bano'];
// Opciones del selector: "dormitorio:2" = Dormitorio 2.
const OPTS = ESPACIOS.flatMap((e) => (MULTI.includes(e.id) ? [1, 2, 3, 4].map((n) => ({ v: `${e.id}:${n}`, l: espacioName(e.id, n) })) : [{ v: e.id, l: e.name }]));
const keyOf = (m?: PhotoMeta) => (m?.space ? (m.n ? `${m.space}:${m.n}` : m.space) : '');
const parse = (v: string): Pick<PhotoMeta, 'space' | 'n'> => {
  if (!v) return { space: undefined, n: undefined };
  const [s, n] = v.split(':');
  return { space: s as EspacioId, n: n ? Number(n) : undefined };
};
const label = (k: string) => (k ? OPTS.find((o) => o.v === k)?.l ?? k : 'Sin espacio');

export function PhotoSorter({ photos, setPhotos, meta, setMeta, onCover, uploading }: {
  photos: string[]; setPhotos: (f: (p: string[]) => string[]) => void; meta: Meta; setMeta: (f: (m: Meta) => Meta) => void; onCover: (u: string) => void; uploading: number;
}) {
  const [byspace, setBySpace] = useState(() => photos.some((u) => meta[u]?.space));
  const [sel, setSel] = useState<string[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null); // grupo bajo el dedo (modo por espacio)
  const ghost = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; id: number; moved: boolean; u: string } | null>(null);
  const covers = photos.filter((u) => meta[u]?.cover);
  const fixCovers = (p: string[]) => coversFirst(p, (x) => !!meta[x]?.cover);

  const setSpace = (us: string[], v: string) => setMeta((m) => {
    const n = { ...m };
    for (const u of us) { n[u] = { ...n[u], ...parse(v) }; if (!n[u].space) { delete n[u].space; delete n[u].n; } }
    return n;
  });

  // ——— Arrastre ———
  const down = (e: React.PointerEvent, u: string) => {
    if ((e.target as HTMLElement).closest('button,select,input')) return;
    const handle = !!(e.target as HTMLElement).closest('.ph-grip');
    if (e.pointerType !== 'mouse' && !handle) return; // en pantallas táctiles, solo desde la manija
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, u };
  };
  const moveTo = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
    if (!s.moved) { s.moved = true; setDragging(s.u); }
    if (ghost.current) { ghost.current.style.transform = `translate(${e.clientX - 40}px, ${e.clientY - 30}px)`; ghost.current.style.display = 'block'; }
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const tile = el?.closest<HTMLElement>('[data-ph]');
    const group = el?.closest<HTMLElement>('[data-group]');
    if (byspace) setOver(group?.dataset.group ?? null);
    if (tile && tile.dataset.ph !== s.u) {
      const target = tile.dataset.ph!;
      setPhotos((p) => {
        const from = p.indexOf(s.u), to = p.indexOf(target);
        if (from < 0 || to < 0) return p;
        const c = [...p]; c.splice(from, 1); c.splice(to, 0, s.u);
        return c;
      });
    }
    // Autoscroll cerca de los bordes de la pantalla.
    if (e.clientY < 70) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 12);
  };
  const up = (e: React.PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    start.current = null;
    if (ghost.current) ghost.current.style.display = 'none';
    if (s.moved) {
      if (byspace && over !== null) setSpace([s.u], over);
      setPhotos(fixCovers);
    } else if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('.ph-grip')) {
      // Un toque sin mover: elige la foto (para asignar espacio a varias juntas).
    }
    setDragging(null);
    setOver(null);
  };
  const toggleSel = (u: string) => setSel((s) => (s.includes(u) ? s.filter((x) => x !== u) : [...s, u]));

  const tile = (u: string) => {
    const i = photos.indexOf(u);
    const m = meta[u];
    return (
      <div
        key={u}
        data-ph={u}
        className={'ph' + (dragging === u ? ' dragging' : '') + (sel.includes(u) ? ' picked' : '') + (m?.cover ? ' is-cover' : '')}
        onPointerDown={(e) => down(e, u)}
        onPointerMove={moveTo}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={u + '-800.webp'} alt={`Foto ${i + 1}`} draggable={false} />
        <span className="ph-grip" aria-hidden="true">⠿</span>
        <button type="button" className={'cover-btn' + (m?.cover ? ' on' : '')} aria-pressed={!!m?.cover} aria-label={m?.cover ? `Sacar la foto ${i + 1} de la portada` : `Poner la foto ${i + 1} en la portada`} title="Portada: va arriba de la ficha" onClick={() => onCover(u)}>
          {m?.cover ? `★ ${covers.indexOf(u) + 1}` : '☆'}
        </button>
        <button type="button" className="x" aria-label={`Quitar foto ${i + 1}`} onClick={() => { setPhotos((x) => x.filter((y) => y !== u)); setSel((s) => s.filter((x) => x !== u)); }}>×</button>
        <label className="ph-pick" title="Elegir para asignar espacio"><input type="checkbox" checked={sel.includes(u)} onChange={() => toggleSel(u)} aria-label={`Elegir foto ${i + 1}`} /></label>
        <select className={'ph-space' + (keyOf(m) ? ' set' : '')} value={keyOf(m)} onChange={(e) => setSpace([u], e.target.value)} aria-label={`Espacio de la foto ${i + 1}`}>
          <option value="">+ Espacio</option>
          {OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
        <div className="mv">
          <button type="button" aria-label="Mover antes" onClick={() => setPhotos((p) => { const c = [...p]; if (i > 0) [c[i - 1], c[i]] = [c[i], c[i - 1]]; return fixCovers(c); })}>‹</button>
          <button type="button" aria-label="Mover después" onClick={() => setPhotos((p) => { const c = [...p]; if (i < c.length - 1) [c[i + 1], c[i]] = [c[i], c[i + 1]]; return fixCovers(c); })}>›</button>
        </div>
      </div>
    );
  };

  // Grupos en el orden de ESPACIOS; "Sin espacio" al final.
  const keys = [...OPTS.map((o) => o.v).filter((k) => photos.some((u) => keyOf(meta[u]) === k)), ''];
  const loading = Array.from({ length: uploading }, (_, i) => <div className="ph loading" key={'u' + i}>Subiendo…</div>);

  if (!photos.length && !uploading) return null;
  return (
    <div className={'psort' + (sel.length ? ' selecting' : '')}>
      <div className="psort-bar">
        <div className="seg-toggle" role="group" aria-label="Cómo ver las fotos">
          <button type="button" aria-pressed={!byspace} onClick={() => setBySpace(false)}>Todas</button>
          <button type="button" aria-pressed={byspace} onClick={() => setBySpace(true)}>Por espacio</button>
        </div>
        <span className="small muted">Arrastralas para ordenarlas{byspace ? ' o para pasarlas a otro espacio' : ''}. Pasá el mouse por una foto para ver sus opciones (en el celu, arrastrá desde ⠿).</span>
      </div>
      {sel.length > 0 && (
        <div className="psort-sel">
          <b className="small">{sel.length} elegidas</b>
          <select className="inp" defaultValue="" onChange={(e) => { if (e.target.value !== '-') { setSpace(sel, e.target.value); setSel([]); setBySpace(true); } e.target.value = '-'; }} aria-label="Asignar espacio a las elegidas">
            <option value="-">Ponerlas en…</option>
            <option value="">Sin espacio</option>
            {OPTS.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
          </select>
          <button type="button" className="btn sm btn-line" onClick={() => setSel([])}>Listo</button>
        </div>
      )}
      {byspace ? (
        <div className="psort-groups">
          {keys.map((k) => {
            const us = photos.filter((u) => keyOf(meta[u]) === k);
            return (
              <section key={k || 'none'} data-group={k} className={'psort-group' + (over === k && dragging ? ' over' : '')}>
                <h3>{label(k)} <span className="muted">· {us.length}</span></h3>
                <div className="photos">{us.map(tile)}{!us.length && <div className="ph empty">Soltá fotos acá</div>}{k === '' && loading}</div>
              </section>
            );
          })}
          {dragging && (
            <div className="psort-new">
              <span className="small">O soltala en un espacio nuevo:</span>
              {OPTS.filter((o) => !keys.includes(o.v)).map((o) => <span key={o.v} data-group={o.v} className={'chip' + (over === o.v ? ' on' : '')}>{o.l}</span>)}
            </div>
          )}
        </div>
      ) : (
        <div className="photos">{photos.map(tile)}{loading}</div>
      )}
      <div ref={ghost} className="ph-ghost" aria-hidden="true">{dragging && /* eslint-disable-next-line @next/next/no-img-element */ <img src={dragging + '-800.webp'} alt="" />}</div>
      <p className="tiny muted" style={{ margin: '8px 0 0' }}>Hasta {MAX_PORTADA} portadas con ☆. En la ficha, la galería muestra las fotos agrupadas por espacio.</p>
    </div>
  );
}
