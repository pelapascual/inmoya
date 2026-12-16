'use client';
import { useActionState, useMemo, useState } from 'react';
import { adminSaveBanner, requestBanner } from '@/lib/server/actions/banners';
import { SLOTS, type Target } from '@/lib/ad-slots';
import { ZONES } from '@/lib/data';
import { TIPOS } from '@/lib/tipos';

type B = {
  id: number; name: string; business_id: number | null; advertiser: string; kind: 'imagen' | 'texto'; image: string | null; image_m: string | null;
  title: string | null; text: string | null; cta: string | null; link: string; color: string | null; slots: string[]; target: Target;
  starts: string; ends: string; weight: number; cap: number; months: number; price: number; status: string;
};
const COLORS = ['#13212C', '#0B7A5E', '#4A1530', '#C2410C', '#1D4ED8', '#6D28D9'];
const money = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR');

export function BannerForm({ mode, prices, reach, b, bizs = [], advertiser = '', iva = false }: {
  mode: 'admin' | 'negocio'; prices: Record<string, number>; reach: Record<string, number>; b?: B; bizs?: { id: number; name: string }[]; advertiser?: string; iva?: boolean;
}) {
  const [state, action, pending] = useActionState(mode === 'admin' ? adminSaveBanner : requestBanner, undefined);
  const [kind, setKind] = useState<'imagen' | 'texto'>(b?.kind ?? 'imagen');
  const [slots, setSlots] = useState<string[]>(b?.slots ?? ['buscar_top']);
  const [months, setMonths] = useState(b?.months ?? 1);
  const [txt, setTxt] = useState({ adv: b?.advertiser ?? advertiser, title: b?.title ?? '', text: b?.text ?? '', cta: b?.cta ?? 'Ver más', color: b?.color ?? COLORS[0] });
  const [img, setImg] = useState<{ w?: string; m?: string }>({ w: b?.image ?? undefined, m: b?.image_m ?? undefined });
  const [zonas, setZonas] = useState<string[]>(b?.target.zonas ?? []);
  const q = useMemo(() => {
    const base = slots.reduce((a, s) => a + (prices[s] ?? 0), 0) * months;
    const off = months >= 6 ? 0.2 : months >= 3 ? 0.1 : 0;
    return { base, off, total: Math.round(base * (1 - off)) };
  }, [slots, months, prices]);
  const people = slots.reduce((a, s) => a + (reach[s] ?? 0), 0);
  const tog = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const [dims, setDims] = useState<{ w?: string; m?: string }>({});
  const pick = (k: 'w' | 'm') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    setImg((p) => ({ ...p, [k]: url }));
    // Revisa la medida: avisa si no es la recomendada para que no salga recortada.
    const im = new Image();
    im.onload = () => {
      const [W, H] = k === 'w' ? [1600, 300] : [800, 800];
      const r = im.naturalWidth / im.naturalHeight, want = W / H;
      const msg = Math.abs(r - want) / want > 0.08
        ? `Tu imagen mide ${im.naturalWidth} × ${im.naturalHeight} px y no tiene la forma del espacio: se va a recortar. Usá ${W} × ${H} px.`
        : im.naturalWidth < W * 0.75 ? `Tu imagen mide ${im.naturalWidth} × ${im.naturalHeight} px: es chica y puede verse borrosa. Ideal ${W} × ${H} px.`
        : `✓ ${im.naturalWidth} × ${im.naturalHeight} px, perfecta.`;
      setDims((d) => ({ ...d, [k]: msg }));
    };
    im.src = url;
  };
  const t = b?.target ?? {};
  return (
    <form action={action} className="bn-form">
      {b && <input type="hidden" name="id" value={b.id} />}
      <div className="bn-cols">
        <div className="bn-main">
          <section className="card">
            <h2>1. ¿Dónde aparece?</h2>
            <p className="small muted" style={{ margin: 0 }}>Podés elegir varios. Siempre van marcados como “Publicidad” y nunca cambian el orden de los resultados.</p>
            <div className="bn-slots">
              {SLOTS.map((s) => (
                <label key={s.id} className={slots.includes(s.id) ? 'on' : ''}>
                  <input type="checkbox" name="slots" value={s.id} checked={slots.includes(s.id)} onChange={() => setSlots(tog(slots, s.id))} />
                  <span className={`bn-mini bn-mini-${s.id}`} aria-hidden="true"><i /></span>
                  <b>{s.name}</b>
                  <span className="small muted">{s.where}</span>
                  <span className="tiny" style={{ fontWeight: 600 }}>📐 {s.size}</span>
                  <span className="bn-price">{money(prices[s.id] ?? s.price)}<small>/mes</small></span>
                </label>
              ))}
            </div>
          </section>

          <section className="card">
            <h2>2. ¿A quién se lo mostramos?</h2>
            <p className="small muted" style={{ margin: 0 }}>Si no marcás nada, lo ve todo el mundo. Segmentar no cuesta más: le pagás al público que te interesa.</p>
            <fieldset className="bn-fs"><legend className="lbl">Zonas</legend>
              <div className="chips">
                {ZONES.map((z) => <label key={z.id}><input type="checkbox" name="zonas" value={z.id} checked={zonas.includes(z.id)} onChange={() => setZonas(tog(zonas, z.id))} /><span>{z.name}</span></label>)}
              </div>
            </fieldset>
            <div className="f2">
              <fieldset className="bn-fs"><legend className="lbl">Operación</legend>
                <div className="chips">{[['venta', 'Compra'], ['alquiler', 'Alquiler']].map(([v, l]) => <label key={v}><input type="checkbox" name="ops" value={v} defaultChecked={t.ops?.includes(v)} /><span>{l}</span></label>)}</div>
              </fieldset>
              <fieldset className="bn-fs"><legend className="lbl">Tipo de propiedad</legend>
                <div className="chips">{TIPOS.map((x) => [x.id, x.short]).map(([v, l]) => <label key={v}><input type="checkbox" name="tipos" value={v} defaultChecked={t.tipos?.includes(v)} /><span>{l}</span></label>)}</div>
              </fieldset>
            </div>
            <details className="bn-more" open={Boolean(t.props?.length || t.hours || (t.device && t.device !== 'todos'))}>
              <summary>Más opciones: avisos puntuales, dispositivo y horario</summary>
              <div className="f2">
                <label className="fld"><span>Solo en la ficha de estos avisos</span><input className="inp" name="props" defaultValue={t.props?.join(', ') ?? ''} placeholder="Ej: 10023, 10051" /><small>El número está en el link de cada propiedad. Ideal para “Créditos para esta casa” o una mudadora.</small></label>
                <label className="fld"><span>Dispositivo</span>
                  <select className="inp" name="device" defaultValue={t.device ?? 'todos'}><option value="todos">Celu y compu</option><option value="celu">Solo celu</option><option value="compu">Solo compu</option></select>
                </label>
                <label className="fld"><span>Horario (desde - hasta)</span>
                  <span className="row" style={{ gap: 6 }}>
                    <select className="inp" name="h_from" defaultValue={t.hours?.[0] ?? ''}><option value="">Todo el día</option>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}</select>
                    <select className="inp" name="h_to" defaultValue={t.hours?.[1] ?? ''}><option value="">—</option>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}</select>
                  </span>
                </label>
                {mode === 'admin' && <label className="fld"><span>Máximo de veces por persona por día</span><input className="inp" name="cap" type="number" min={0} max={50} defaultValue={b?.cap ?? 0} /><small>0 = sin tope</small></label>}
              </div>
            </details>
          </section>

          <section className="card">
            <h2>3. El anuncio</h2>
            <div className="seg-pick">
              <label><input type="radio" name="kind" value="imagen" checked={kind === 'imagen'} onChange={() => setKind('imagen')} /><span>Tengo la imagen</span></label>
              <label><input type="radio" name="kind" value="texto" checked={kind === 'texto'} onChange={() => setKind('texto')} /><span>Solo texto (lo armamos con tus colores)</span></label>
            </div>
            <div className="f2">
              {mode === 'admin' && <label className="fld"><span>Anunciante</span><input className="inp" name="advertiser" value={txt.adv} onChange={(e) => setTxt({ ...txt, adv: e.target.value })} required maxLength={80} placeholder="Ej: Banco Nación, Mudanzas Andes" /></label>}
              <label className="fld"><span>Link al tocar</span><input className="inp" name="link" defaultValue={b?.link ?? ''} required placeholder="https://tuweb.com o wa.me/549261…" /></label>
            </div>
            {kind === 'imagen' && (
              <div className="f2">
                <label className="fld"><span>Imagen ancha (compu) <b className="bn-size">1600 × 300 px</b></span><input className="inp" type="file" name="image" accept="image/*" onChange={pick('w')} />
                  <small className={dims.w ? (dims.w.startsWith('✓') ? 'bn-ok' : 'bn-warn') : ''}>{dims.w ?? 'Se usa arriba de la portada, del buscador, en la ficha y en Buscá tu casa. JPG o PNG, menos de 1 MB.'}</small></label>
                <label className="fld"><span>Imagen cuadrada (celu y tarjetas) <b className="bn-size">800 × 800 px</b></span><input className="inp" type="file" name="image_m" accept="image/*" onChange={pick('m')} />
                  <small className={dims.m ? (dims.m.startsWith('✓') ? 'bn-ok' : 'bn-warn') : ''}>{dims.m ?? 'Se usa en el celu, entre los resultados y al costado del buscador.'}</small></label>
              </div>
            )}
            <div className="f2">
              <label className="fld"><span>Título</span><input className="inp" name="title" value={txt.title} onChange={(e) => setTxt({ ...txt, title: e.target.value })} maxLength={120} placeholder="Ej: Tu crédito hipotecario en 48 h" /></label>
              <label className="fld"><span>Botón</span><input className="inp" name="cta" value={txt.cta} onChange={(e) => setTxt({ ...txt, cta: e.target.value })} maxLength={30} /></label>
            </div>
            <label className="fld"><span>Texto corto</span><input className="inp" name="text" value={txt.text} onChange={(e) => setTxt({ ...txt, text: e.target.value })} maxLength={200} placeholder="Una línea que diga por qué tocar" /></label>
            {kind === 'texto' && (
              <fieldset className="bn-fs"><legend className="lbl">Color</legend>
                <div className="row" style={{ gap: 8 }}>
                  {COLORS.map((c) => <label key={c} className="bn-color" style={{ background: c }}><input type="radio" name="color" value={c} checked={txt.color === c} onChange={() => setTxt({ ...txt, color: c })} aria-label={c} /></label>)}
                </div>
              </fieldset>
            )}
            {kind === 'imagen' && <input type="hidden" name="color" value={txt.color} />}
          </section>

          {mode === 'admin' && (
            <section className="card">
              <h2>4. Fechas y cobro</h2>
              <div className="f2">
                <label className="fld"><span>Nombre interno</span><input className="inp" name="name" defaultValue={b?.name ?? ''} placeholder="Ej: Hot Sale Banco" /></label>
                <label className="fld"><span>Desde</span><input className="inp" type="date" name="starts" defaultValue={b?.starts ?? ''} /></label>
                <label className="fld"><span>Hasta</span><input className="inp" type="date" name="ends" defaultValue={b?.ends ?? ''} /><small>Vacío = según los meses</small></label>
                <label className="fld"><span>Peso en la rotación</span><select className="inp" name="weight" defaultValue={b?.weight ?? 1}>{[1, 2, 3, 5, 10].map((w) => <option key={w} value={w}>{w === 1 ? 'Normal' : `×${w}`}</option>)}</select></label>
                <label className="fld"><span>Precio acordado</span><input className="inp" name="price" inputMode="numeric" defaultValue={b?.price || ''} placeholder={money(q.total)} /></label>
              </div>
              {!b && (
                <>
                  <label className="fld"><span>¿Es de un negocio de inmoya?</span>
                    <select className="inp" name="business_id" defaultValue=""><option value="">No, anunciante externo</option>{bizs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
                  </label>
                  <label className="tg"><span>Generarle el cobro (sale al aire cuando paga)</span><input type="checkbox" name="charge" /></label>
                  <label className="tg"><span>Dejarlo pausado por ahora</span><input type="checkbox" name="status" value="pausado" /></label>
                </>
              )}
            </section>
          )}
        </div>

        <aside className="bn-side">
          <div className="card bn-prev">
            <h2>Así se ve</h2>
            <div className="bn-prev-site" aria-hidden="true">
              <div className="bn-prev-bar" />
              {kind === 'imagen' && (img.w || img.m) ? (
                <div className="adb adb-wide adb-imagen" style={{ pointerEvents: 'none' }}><img src={img.w || img.m} alt="" /><span className="adb-tag">Publicidad · {txt.adv || 'Anunciante'}</span></div>
              ) : (
                <div className="adb adb-wide adb-texto" style={{ ['--adc' as string]: txt.color, pointerEvents: 'none', aspectRatio: 'auto', minHeight: 120 }}>
                  <span className="adb-txt"><span className="adb-adv">{txt.adv || 'Anunciante'}</span><strong>{txt.title || 'Tu título acá'}</strong>{txt.text && <span className="adb-p">{txt.text}</span>}{txt.cta && <span className="adb-cta">{txt.cta} →</span>}</span>
                  <span className="adb-tag">Publicidad</span>
                </div>
              )}
              <div className="bn-prev-cards"><i /><i /><i /></div>
            </div>
            {kind === 'imagen' && img.m && <div className="bn-prev-m"><span className="small muted">En el celu:</span><div className="adb adb-card adb-imagen" style={{ pointerEvents: 'none', maxWidth: 180 }}><img src={img.m} alt="" /></div></div>}
          </div>
          <div className="card bn-quote">
            <h2>Precio</h2>
            <label className="fld"><span>Duración</span>
              <select className="inp" name="months" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                {[1, 2, 3, 6, 12].map((m) => <option key={m} value={m}>{m} {m > 1 ? 'meses' : 'mes'}{m >= 6 ? ' · 20% off' : m >= 3 ? ' · 10% off' : ''}</option>)}
              </select>
            </label>
            {slots.map((s) => <div key={s} className="bn-q"><span>{SLOTS.find((x) => x.id === s)?.name}</span><b>{money((prices[s] ?? 0) * months)}</b></div>)}
            {q.off > 0 && <div className="bn-q off"><span>Descuento por {months} meses</span><b>− {money(q.base - q.total)}</b></div>}
            <div className="bn-q tot"><span>Total {mode === 'negocio' && iva ? '(+ IVA)' : ''}</span><b>{money(q.total)}</b></div>
            <p className="small muted" style={{ margin: 0 }}>{people ? `Estos espacios se vieron ${people.toLocaleString('es-AR')} veces en los últimos 30 días.` : 'Espacios nuevos: todavía no hay historial de vistas.'}{zonas.length ? ' Al segmentar por zona, lo ve solo quien busca ahí.' : ''}</p>
            {state?.error && <div className="err" role="alert">{state.error}</div>}
            <button className="btn btn-primary" disabled={pending || !slots.length}>
              {pending ? 'Guardando…' : mode === 'negocio' ? `Contratar y pagar ${money(q.total)}` : b ? 'Guardar cambios' : 'Crear banner'}
            </button>
            {mode === 'negocio' && <p className="small muted" style={{ margin: 0 }}>Pagás por transferencia al alias y sale al aire apenas se aprueba el comprobante. El equipo de inmoya revisa que el anuncio cumpla las reglas.</p>}
          </div>
        </aside>
      </div>
    </form>
  );
}
