'use client';
// Jueguito de la página 404: Moya salta casas y edificios. Sin sonido, sin cargar nada extra; el récord queda en el teléfono.
import { useEffect, useRef, useState } from 'react';

const H = 360, GROUND = 300;
// Ancho lógico: en celu más angosto, así se lee bien y los obstáculos tienen tamaño de dedo.
let W = 1052;
const C = { night: '#13212C', night2: '#1B2E3B', mint: '#5EE0B5', green: '#0B7A5E', bone: '#F2F4F6', gray: '#3B4F5E', win: '#FFD66B' };
type Obs = { kind: 'casa' | 'edificio' | 'dos'; w: number; h: number; x: number; seed: number };
type Game = { mode: 'ready' | 'run' | 'over'; t: number; speed: number; score: number; y: number; vy: number; obs: Obs[]; keys: { x: number; y: number; got?: boolean }[]; next: number; nextKey: number; cityX: number; hillX: number; blink: number; pop: { x: number; y: number; life: number }[] };
const newGame = (): Game => ({ mode: 'run', t: 0, speed: 6, score: 0, y: 0, vy: 0, obs: [], keys: [], next: 50, nextKey: 140, cityX: 0, hillX: 0, blink: 0, pop: [] });
const stars = Array.from({ length: 40 }, (_, i) => ({ x: (i * 137) % 1052, y: 14 + ((i * 53) % 120), r: i % 3 === 0 ? 1.6 : 1 }));

export function YaGame() {
  const cv = useRef<HTMLCanvasElement>(null);
  const g = useRef<Game>({ ...newGame(), mode: 'ready' });
  const bestRef = useRef(0);
  const [best, setBest] = useState(0);

  useEffect(() => {
    try { bestRef.current = Number(localStorage.getItem('iy_juego') || 0); setBest(bestRef.current); } catch {}
    const jump = () => {
      if (g.current.mode !== 'run') { g.current = newGame(); return; }
      if (g.current.y === 0) g.current.vy = 15.5;
    };
    const onKey = (e: KeyboardEvent) => {
      const tg = (e.target as HTMLElement | null)?.tagName;
      if ((e.key === ' ' || e.key === 'ArrowUp') && tg !== 'INPUT' && tg !== 'SELECT' && tg !== 'TEXTAREA') { e.preventDefault(); jump(); }
    };
    const el = cv.current!;
    W = el.clientWidth && el.clientWidth < 700 ? 620 : 1052;
    el.width = W;
    const onDown = (e: PointerEvent) => { e.preventDefault(); el.focus(); jump(); };
    window.addEventListener('keydown', onKey);
    el.addEventListener('pointerdown', onDown);

    const house = (ctx: CanvasRenderingContext2D, x: number, w: number, h: number, seed: number) => {
      ctx.fillStyle = C.bone; ctx.fillRect(x, GROUND - h + 16, w, h - 16);
      ctx.fillStyle = C.green; ctx.beginPath(); ctx.moveTo(x - 6, GROUND - h + 18); ctx.lineTo(x + w / 2, GROUND - h - 4); ctx.lineTo(x + w + 6, GROUND - h + 18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = seed % 2 ? C.win : C.night2; ctx.fillRect(x + 8, GROUND - h + 24, 12, 10);
      ctx.fillStyle = C.night; ctx.fillRect(x + w - 20, GROUND - 20, 12, 20);
    };
    const building = (ctx: CanvasRenderingContext2D, x: number, w: number, h: number, seed: number) => {
      ctx.fillStyle = '#9FB3C0'; ctx.fillRect(x, GROUND - h, w, h);
      ctx.fillStyle = C.mint; ctx.fillRect(x - 2, GROUND - h - 4, w + 4, 6);
      for (let r = 0; GROUND - h + 10 + r * 14 < GROUND - 10; r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = (seed + r * 3 + c) % 4 === 0 ? C.win : C.night2; ctx.fillRect(x + 7 + c * 16, GROUND - h + 10 + r * 14, 9, 8); }
    };
    const ya = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, dead: boolean) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(40 / 64, 40 / 64);
      if (dead) { ctx.translate(32, 32); ctx.rotate(0.35); ctx.translate(-32, -32); }
      ctx.fillStyle = C.mint; ctx.beginPath(); ctx.moveTo(8, 27); ctx.lineTo(32, 8); ctx.lineTo(56, 27); ctx.lineTo(56, 45); ctx.quadraticCurveTo(56, 52, 49, 52); ctx.lineTo(27, 52); ctx.lineTo(16, 61); ctx.lineTo(16, 52); ctx.lineTo(15, 52); ctx.quadraticCurveTo(8, 52, 8, 45); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = C.night; ctx.lineWidth = 5.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath();
      if (dead) { ctx.moveTo(22, 28); ctx.lineTo(30, 36); ctx.moveTo(30, 28); ctx.lineTo(22, 36); ctx.moveTo(36, 28); ctx.lineTo(44, 36); ctx.moveTo(44, 28); ctx.lineTo(36, 36); }
      else { ctx.moveTo(21, 33); ctx.lineTo(28.5, 40.5); ctx.lineTo(44, 25); }
      ctx.stroke(); ctx.restore();
      if (!dead && g.current.y === 0) { ctx.fillStyle = C.mint; const k = Math.floor(t / 5) % 2; ctx.fillRect(x + 10 + k * 6, y + 40, 6, 4); ctx.fillRect(x + 26 - k * 6, y + 40, 6, 4); }
    };
    const step = () => {
      const s = g.current;
      if (s.mode !== 'run') { s.blink++; return; }
      s.t++;
      s.speed = 6 + Math.floor(s.score / 300) * 0.8;
      s.score += s.speed / 12;
      s.vy -= 0.85; s.y = Math.max(0, s.y + s.vy); if (s.y === 0) s.vy = 0;
      s.cityX = (s.cityX + s.speed * 0.35) % 400; s.hillX = (s.hillX + s.speed * 0.12) % W;
      if (--s.next <= 0) {
        const r = Math.random(), lvl = Math.min(3, Math.floor(s.score / 400));
        const o: Obs = r < 0.45 ? { kind: 'casa', w: 52, h: 46, x: 0, seed: 0 } : r < 0.8 ? { kind: 'edificio', w: 40, h: 72 + lvl * 6, x: 0, seed: 0 } : { kind: 'dos', w: 96, h: 46, x: 0, seed: 0 };
        o.x = W + 20; o.seed = Math.floor(Math.random() * 1000); s.obs.push(o);
        s.next = Math.max(38, 70 - lvl * 8) + Math.floor(Math.random() * 50);
      }
      if (--s.nextKey <= 0) { s.keys.push({ x: W + 20, y: 90 + Math.random() * 70 }); s.nextKey = 160 + Math.floor(Math.random() * 160); }
      s.obs.forEach((o) => { o.x -= s.speed; }); s.obs = s.obs.filter((o) => o.x + o.w > -10);
      s.keys.forEach((k) => { k.x -= s.speed; }); s.keys = s.keys.filter((k) => k.x > -20 && !k.got);
      s.pop.forEach((p) => { p.life--; p.y -= 1; }); s.pop = s.pop.filter((p) => p.life > 0);
      const px = 110, py = GROUND - 44 - s.y, pw = 40, ph = 40;
      s.keys.forEach((k) => { if (Math.abs(k.x - (px + pw / 2)) < 26 && Math.abs(k.y - (py + ph / 2)) < 30) { k.got = true; s.score += 50; s.pop.push({ x: k.x, y: k.y, life: 30 }); } });
      if (s.obs.some((o) => px + pw - 8 > o.x + 4 && px + 8 < o.x + o.w - 4 && py + ph - 4 > GROUND - o.h + 4)) {
        s.mode = 'over'; s.blink = 0;
        const sc = Math.floor(s.score);
        if (sc > bestRef.current) { bestRef.current = sc; setBest(sc); try { localStorage.setItem('iy_juego', String(sc)); } catch {} }
      }
    };
    const draw = () => {
      const ctx = el.getContext('2d'); if (!ctx) return;
      const s = g.current, bst = bestRef.current;
      ctx.fillStyle = C.night; ctx.fillRect(0, 0, W, H);
      stars.filter((st) => st.x < W).forEach((st) => { ctx.fillStyle = 'rgba(242,244,246,0.7)'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 7); ctx.fill(); });
      ctx.fillStyle = C.bone; ctx.beginPath(); ctx.arc(W - 152, 62, 22, 0, 7); ctx.fill(); ctx.fillStyle = C.night; ctx.beginPath(); ctx.arc(W - 142, 55, 20, 0, 7); ctx.fill();
      for (let k = -1; k < 2; k++) {
        const ox = k * W - s.hillX; ctx.fillStyle = '#22394A'; ctx.beginPath(); ctx.moveTo(ox, 230);
        [[90, 150], [170, 196], [260, 128], [330, 180], [440, 112], [520, 170], [610, 140], [700, 190], [800, 120], [880, 176], [960, 146], [W, 230]].forEach(([a, b]) => ctx.lineTo(ox + a, b)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(242,244,246,0.85)'; [[260, 128], [440, 112], [800, 120]].forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(ox + a - 16, b + 14); ctx.lineTo(ox + a, b); ctx.lineTo(ox + a + 16, b + 14); ctx.closePath(); ctx.fill(); });
      }
      for (let i = -1; i < 4; i++) { const ox = i * 400 - s.cityX; ctx.fillStyle = C.night2; [[0, 60, 40], [50, 90, 30], [90, 50, 55], [160, 110, 34], [210, 70, 48], [280, 40, 60], [345, 95, 40]].forEach(([a, h, w]) => ctx.fillRect(ox + a, GROUND - h, w, h)); }
      ctx.fillStyle = C.gray; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = C.mint; for (let i = 0; i < 20; i++) { const x = ((i * 80 - (s.t * s.speed) % 80) + W) % (W + 80) - 40; ctx.fillRect(x, GROUND + 28, 36, 4); }
      s.obs.forEach((o) => { if (o.kind === 'edificio') building(ctx, o.x, o.w, o.h, o.seed); else if (o.kind === 'casa') house(ctx, o.x, o.w, o.h, o.seed); else { house(ctx, o.x, 46, 46, o.seed); house(ctx, o.x + 50, 46, 40, o.seed + 1); } });
      s.keys.forEach((k) => { ctx.strokeStyle = C.win; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(k.x - 6, k.y, 7, 0, 7); ctx.moveTo(k.x + 1, k.y); ctx.lineTo(k.x + 16, k.y); ctx.moveTo(k.x + 12, k.y); ctx.lineTo(k.x + 12, k.y + 6); ctx.stroke(); });
      s.pop.forEach((p) => { ctx.fillStyle = C.win; ctx.font = '700 18px "Space Grotesk", sans-serif'; ctx.fillText('+50', p.x - 12, p.y - 10); });
      ya(ctx, 110, GROUND - 44 - s.y, s.t, s.mode === 'over');
      ctx.fillStyle = C.bone; ctx.font = '700 22px "Space Grotesk", sans-serif'; ctx.textAlign = 'right';
      ctx.fillText(String(Math.floor(s.score)).padStart(5, '0'), W - 24, 36);
      ctx.fillStyle = '#9FB3C0'; ctx.font = '600 14px Inter, sans-serif'; ctx.fillText('RÉCORD ' + String(bst).padStart(5, '0'), W - 24, 58);
      ctx.textAlign = 'center';
      if (s.mode !== 'run') {
        ctx.fillStyle = 'rgba(19,33,44,0.72)'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = C.bone; ctx.font = '700 34px "Space Grotesk", sans-serif';
        ctx.fillText(s.mode === 'ready' ? 'Ayudá a Moya a llegar a casa' : '¡Uy! Moya chocó con ' + (s.obs.some((o) => o.kind === 'edificio' && o.x < 200) ? 'un edificio' : 'una casa'), W / 2, 140);
        ctx.font = '500 18px Inter, sans-serif'; ctx.fillStyle = '#C9D3DA';
        if (s.mode === 'over') ctx.fillText('Hiciste ' + Math.floor(s.score) + ' puntos' + (Math.floor(s.score) >= bst && bst > 0 ? '. ¡Nuevo récord!' : '.'), W / 2, 176);
        if (Math.floor(s.blink / 30) % 2 === 0 || s.mode === 'ready') { ctx.fillStyle = C.mint; ctx.font = '700 20px Inter, sans-serif'; ctx.fillText(s.mode === 'ready' ? (W < 700 ? 'Tocá para empezar' : 'Tocá o apretá espacio para empezar') : 'Tocá para jugar de nuevo', W / 2, s.mode === 'ready' ? 180 : 214); }
      }
      ctx.textAlign = 'left';
    };
    let raf = 0;
    const loop = () => { step(); draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); el.removeEventListener('pointerdown', onDown); };
  }, []);

  return (
    <>
      <div style={{ marginTop: 16, borderRadius: 24, overflow: 'hidden', background: C.night, boxShadow: '0 16px 40px rgba(19,33,44,0.25)' }}>
        <canvas ref={cv} width={1052} height={H} tabIndex={0} role="img" aria-label={`Juego: Moya salta casas y edificios. Tocá o apretá espacio para saltar. Récord ${best} puntos.`}
          style={{ display: 'block', width: '100%', height: 'auto', touchAction: 'manipulation', outline: 'none', cursor: 'pointer' }} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginTop: 12, fontSize: 14 }} className="muted">
        <span>Un toque: salta. Las llaves suman 50 puntos. Cada 300 puntos, el barrio va más rápido.</span>
        <span>Tu récord: <strong style={{ color: 'var(--text)' }}>{best}</strong></span>
      </div>
    </>
  );
}
