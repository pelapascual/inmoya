'use client';
import { useEffect, useRef, useState } from 'react';
import { ANCHORS } from '@/lib/geo-map';
import { ZONES } from '@/lib/data';
import { buscarDireccion } from '@/lib/server/actions/ubicacion';

// Mapa liviano (teselas de OpenStreetMap, sin librerías) para marcar dónde está la propiedad.
// Es opcional: si no se marca nada, se ubica sola por la calle o queda en su zona.
const T = 256;
const REGION_CENTER: Record<string, [number, number]> = { bariloche: [-41.1335, -71.3103], 'gran-cordoba': [-31.4201, -64.1888] };

function zoneCenter(zona: string): [number, number] {
  const a = ANCHORS.find((x) => x.id === zona);
  if (a) return [a.lat, a.lon];
  const z = ZONES.find((x) => x.id === zona);
  return (z && REGION_CENTER[z.region]) || [-32.8895, -68.8458];
}
const lon2x = (lon: number, z: number) => ((lon + 180) / 360) * T * 2 ** z;
const lat2y = (lat: number, z: number) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * T * 2 ** z; };
const x2lon = (x: number, z: number) => (x / (T * 2 ** z)) * 360 - 180;
const y2lat = (y: number, z: number) => { const n = Math.PI - (2 * Math.PI * y) / (T * 2 ** z); return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))); };

export function MapPicker({ zona, lat, lon, near }: { zona: string; lat: number | null; lon: number | null; near: [number, number] | null }) {
  const [pin, setPin] = useState<[number, number] | null>(lat != null && lon != null ? [lat, lon] : null);
  const [center, setCenter] = useState<[number, number]>(() => pin ?? near ?? zoneCenter(zona));
  const [zoom, setZoom] = useState(pin ? 16 : near ? 15 : 14);
  const [w, setW] = useState(600);
  const [open, setOpen] = useState(!!pin);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const H = 280;

  // Si cambia la zona y no hay punto marcado, el mapa va a la zona nueva.
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (!pin) { setCenter(zoneCenter(zona)); setZoom(14); } }, [zona]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);

  const cx = lon2x(center[1], zoom), cy = lat2y(center[0], zoom);
  const left = cx - w / 2, top = cy - H / 2;
  const tiles: { x: number; y: number; k: string }[] = [];
  const n = 2 ** zoom;
  for (let tx = Math.floor(left / T); tx <= Math.floor((left + w) / T); tx++)
    for (let ty = Math.floor(top / T); ty <= Math.floor((top + H) / T); ty++)
      if (ty >= 0 && ty < n) tiles.push({ x: tx, y: ty, k: `${zoom}/${tx}/${ty}` });

  function onDown(e: React.PointerEvent) {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, cx, cy, moved: false };
  }
  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
    if (d.moved) setCenter([y2lat(d.cy - dy, zoom), x2lon(d.cx - dx, zoom)]);
  }
  function onUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const px = left + (e.clientX - r.left), py = top + (e.clientY - r.top);
    setPin([+y2lat(py, zoom).toFixed(6), +x2lon(px, zoom).toFixed(6)]);
    setMsg('');
  }
  async function buscar() {
    const f = box.current?.closest('form');
    if (!f) return;
    setBusy(true); setMsg('');
    const fd = new FormData(f);
    const r = await buscarDireccion(String(fd.get('calle') || ''), String(fd.get('barrio') || ''), String(fd.get('zona') || zona)).catch(() => null);
    setBusy(false);
    if (!r) return setMsg('No encontramos esa dirección. Movete por el mapa y tocá donde está.');
    setCenter([r.lat, r.lon]); setZoom(17); setPin([r.lat, r.lon]);
    setMsg('¿Es ahí? Si no, tocá el lugar justo en el mapa.');
  }

  if (!open) {
    return (
      <div className="mp-closed">
        <input type="hidden" name="lat" value="" /><input type="hidden" name="lon" value="" />
        <button type="button" className="btn sm btn-line" onClick={() => setOpen(true)}>📍 Marcar la ubicación en el mapa (opcional)</button>
      </div>
    );
  }
  const pinX = pin ? lon2x(pin[1], zoom) - left : 0, pinY = pin ? lat2y(pin[0], zoom) - top : 0;
  return (
    <div className="mp">
      <input type="hidden" name="lat" value={pin ? pin[0] : ''} />
      <input type="hidden" name="lon" value={pin ? pin[1] : ''} />
      <div className="mp-head">
        <span><b>Ubicación en el mapa</b> <small className="muted">· opcional · tocá donde está la propiedad</small></span>
        <span className="row" style={{ gap: 6 }}>
          <button type="button" className="btn sm btn-line" onClick={buscar} disabled={busy}>{busy ? 'Buscando…' : 'Buscar la calle'}</button>
          {pin && <button type="button" className="btn sm btn-line" onClick={() => { setPin(null); setMsg('Sacamos el punto: se ubica sola por la calle o la zona.'); }}>Quitar punto</button>}
        </span>
      </div>
      <div ref={box} className="mp-map" style={{ height: H }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => (drag.current = null)}
        onWheel={(e) => { e.preventDefault(); setZoom((z) => Math.max(5, Math.min(18, z + (e.deltaY < 0 ? 1 : -1)))); }}>
        {tiles.map((t) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={t.k} alt="" draggable={false} src={`https://tile.openstreetmap.org/${zoom}/${((t.x % n) + n) % n}/${t.y}.png`}
            style={{ position: 'absolute', left: t.x * T - left, top: t.y * T - top, width: T, height: T }} />
        ))}
        {pin && <span className="mp-pin" style={{ left: pinX, top: pinY }} aria-label="Punto marcado">📍</span>}
        <div className="mp-zoom">
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setZoom((z) => Math.min(18, z + 1))} aria-label="Acercar">+</button>
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={() => setZoom((z) => Math.max(5, z - 1))} aria-label="Alejar">−</button>
        </div>
        <a className="mp-attr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" onPointerDown={(e) => e.stopPropagation()}>© OpenStreetMap</a>
      </div>
      {msg && <small className="muted">{msg}</small>}
      {!msg && <small className="muted">{pin ? 'Punto marcado. Lo usamos para mostrar qué hay cerca; en el aviso no se ve la dirección exacta.' : 'Si no marcás nada, la ubicamos sola por la calle (si la cargaste) o por la zona.'}</small>}
    </div>
  );
}
