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
  const [room, setRoom] = useState<string | null>(null); // espacio abierto (como el "recorrido de fotos" de los portales de alquiler)
  const [adding, setAdding] = useState<string[] | null>(null); // fotos elegidas para sumar al espacio abierto
  const [newRoom, setNewRoom] = useState(false);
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
          <button type="button" aria-pressed={!byspace} onClick={() => { setBySpace(false); setRoom(null); setAdding(null); }}>Todas</button>
          <button type="button" aria-pressed={byspace} onClick={() => setBySpace(true)}>Por espacio</button>
        </div>
        <span className="small muted">{byspace ? 'Como un recorrido: cada espacio con sus fotos. Tocá un espacio para verlo y sumarle fotos.' : 'Arrastralas para ordenarlas. Pasá el mouse por una foto para ver sus opciones (en el celu, arrastrá desde ⠿).'}</span>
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
      {byspace && room === null ? (
        <div className="rooms-wrap">
          <div className="rooms">
            {keys.filter((k) => k).map((k) => {
              const us = photos.filter((u) => keyOf(meta[u]) === k);
              return (
                <button type="button" key={k} data-group={k} className={'room' + (over === k && dragging ? ' over' : '')} onClick={() => setRoom(k)}>
                  <span className="room-img">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={us[0] + '-800.webp'} alt="" draggable={false} /></span>
                  <b>{label(k)}</b>
                  <span className="small muted">{us.length === 1 ? '1 foto' : `${us.length} fotos`}</span>
                </button>
              );
            })}
            {newRoom ? (
              <div className="room room-add open">
                <span className="small"><b>¿Qué espacio?</b></span>
                <select className="inp" autoFocus defaultValue="" onChange={(e) => { const v = e.target.value; if (v) { setNewRoom(false); setRoom(v); setAdding([]); } }} aria-label="Elegir el espacio nuevo">
                  <option value="" disabled>Elegí uno…</option>
                  {OPTS.filter((o) => !keys.includes(o.v)).map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                </select>
                <button type="button" className="btn sm btn-line" onClick={() => setNewRoom(false)}>Cancelar</button>
              </div>
            ) : (
              <button type="button" className="room room-add" onClick={() => setNewRoom(true)}>
                <span className="room-img plus" aria-hidden="true">+</span>
                <b>Agregar espacio</b>
                <span className="small muted">Living, cocina, dormitorio…</span>
              </button>
            )}
          </div>
          <section data-group="" className={'psort-loose' + (over === '' && dragging ? ' over' : '')}>
            <h3>Fotos sin espacio <span className="muted">· {photos.filter((u) => !keyOf(meta[u])).length}</span></h3>
            {photos.some((u) => !keyOf(meta[u])) || uploading ? (
              <>
                <p className="tiny muted" style={{ margin: '0 0 8px' }}>Arrastralas a un espacio de arriba, o entrá a un espacio y tocá &quot;Agregar fotos&quot;.</p>
                <div className="photos">{photos.filter((u) => !keyOf(meta[u])).map(tile)}{loading}</div>
              </>
            ) : <p className="tiny muted" style={{ margin: 0 }}>¡Todas tienen su espacio! 🎉</p>}
          </section>
        </div>
      ) : byspace && room !== null ? (
        <div className="room-open">
          <div className="room-head">
            <button type="button" className="btn sm btn-line" onClick={() => { setRoom(null); setAdding(null); }}>← Todos los espacios</button>
            <h3>{label(room)} <span className="muted">· {photos.filter((u) => keyOf(meta[u]) === room).length}</span></h3>
            {adding === null && <button type="button" className="btn sm btn-mint" onClick={() => setAdding([])}>+ Agregar fotos</button>}
          </div>
          {adding !== null ? (
            <div className="room-pick">
              <p className="small" style={{ margin: '0 0 8px' }}>Tocá las fotos que son de <b>{label(room)}</b>. Primero van las que no tienen espacio.</p>
              <div className="photos">
                {[...photos.filter((u) => !keyOf(meta[u])), ...photos.filter((u) => keyOf(meta[u]) && keyOf(meta[u]) !== room)].map((u) => (
                  <button type="button" key={u} className={'ph pick' + (adding.includes(u) ? ' picked' : '')} aria-pressed={adding.includes(u)} onClick={() => setAdding((a) => (a!.includes(u) ? a!.filter((x) => x !== u) : [...a!, u]))}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u + '-800.webp'} alt="" />
                    <span className="pick-mark" aria-hidden="true">{adding.includes(u) ? '✓' : ''}</span>
                    {keyOf(meta[u]) && <span className="pick-from">{label(keyOf(meta[u]))}</span>}
                  </button>
                ))}
              </div>
              <div className="room-pick-bar">
                <button type="button" className="btn btn-primary" disabled={!adding.length} onClick={() => { setSpace(adding, room); setAdding(null); }}>{adding.length ? `Agregar ${adding.length} ${adding.length === 1 ? 'foto' : 'fotos'}` : 'Elegí fotos'}</button>
                <button type="button" className="btn btn-line" onClick={() => setAdding(null)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <>
              <div className="photos room-photos" data-group={room}>
                {photos.filter((u) => keyOf(meta[u]) === room).map(tile)}
                {!photos.some((u) => keyOf(meta[u]) === room) && <div className="ph empty">Todavía no tiene fotos</div>}
              </div>
              <p className="tiny muted" style={{ margin: '8px 0 0' }}>Arrastralas para ordenarlas. Para sacar una de acá, cambiale el espacio abajo a la izquierda.</p>
            </>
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
