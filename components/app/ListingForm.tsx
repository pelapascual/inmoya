'use client';
import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { adminSaveListing, saveListing } from '@/lib/server/actions/panel';
import { STATUS_LABEL } from '@/lib/plans';
import { ZONES } from '@/lib/data';
import { liveRegions } from '@/lib/geo';
import { parseMedia } from '@/lib/media';
import type { MediaLink, Tipo } from '@/lib/types';
import { GROUPS, TIPOS, attrsFor, tipoDef, type Attrs } from '@/lib/tipos';
import { TempCalendar, daysToRanges } from '../TempCalendar';
import { addDays, busyToStr, parseBusy } from '@/lib/temporario';
import { MAX_PORTADA, coversFirst, type PhotoMeta } from '@/lib/gallery';
import { PhotoSorter } from './PhotoSorter';
import { ORIENTS, normOrient } from '@/lib/orient';
import { COCHERAS, cocheraTipo } from '@/lib/cochera';
import { MapPicker } from './MapPicker';
import { mejorarDescripcion } from '@/lib/server/actions/descripcion';

export type ListingInit = {
  id?: number; op: string; tipo: string; title: string; zona: string; barrio: string; calle: string; price: number; currency: string;
  exp: number; m2: number; m2t: number; amb: number; dorms: number; baths: number; cochera: number; antig: number; piso: number;
  calef: string; orient: string; description: string; feats: Record<string, boolean>; photos: string[]; photoMeta?: Record<string, PhotoMeta>; media: MediaLink[]; instagram: string;
  status?: string; source?: string; attrs?: Attrs; lat?: number | null; lon?: number | null;
};

const ADMIN_STATUSES = ['activa', 'revision', 'borrador', 'pausada', 'reservada', 'vendida', 'rechazada'];

const FEATS: [string, string][] = [
  ['patio', 'Patio'], ['pileta', 'Pileta'], ['parrilla', 'Parrilla'], ['aire', 'Aire acondicionado'],
  ['pets', 'Acepta mascotas'], ['priv', 'Barrio privado'], ['credito', 'Apto crédito'], ['amob', 'Amoblado'],
];

async function shrink(file: File): Promise<Blob> {
  // Achicamos en el navegador antes de subir: menos datos móviles y subida más rápida.
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise((r) => c.toBlob((b) => r(b ?? file), 'image/jpeg', 0.88));
  } catch {
    return file;
  }
}

/** `admin`: lo edita el super admin desde su panel (cualquier propiedad del sitio, sin los topes del plan y eligiendo el estado). */
export function ListingForm({ init, bizInstagram, bizName, offZones = [], offBarrios = [], regions, admin = false }: { init: ListingInit; bizInstagram: string | null; bizName: string; offZones?: string[]; offBarrios?: string[]; regions?: string[]; admin?: boolean }) {
  const [state, action, pending] = useActionState(admin ? adminSaveListing : saveListing, undefined);
  const [op, setOp] = useState(init.op);
  const [tipo, setTipo] = useState(init.tipo as Tipo);
  const td = tipoDef(tipo);
  const ax = attrsFor(tipo);
  const a0 = init.attrs ?? {};
  const [zona, setZona] = useState(init.zona);
  const [photos, setPhotos] = useState<string[]>(init.photos);
  // Fotos marcadas como portada (van arriba de la ficha). Todas igual quedan en la galería.
  const [meta, setMeta] = useState<Record<string, PhotoMeta>>(init.photoMeta ?? {});
  const covers = photos.filter((u) => meta[u]?.cover);
  const toggleCover = (u: string) => {
    const on = !meta[u]?.cover;
    if (on && covers.length >= MAX_PORTADA) return setUpErr(`Podés marcar hasta ${MAX_PORTADA} fotos como portada. Desmarcá alguna primero.`);
    setUpErr('');
    const next = { ...meta, [u]: { ...meta[u], cover: on } };
    setMeta(next);
    // Las portadas van primero, en el orden en que están: la primera es la de tarjetas y redes.
    setPhotos((p) => coversFirst(p, (x) => !!next[x]?.cover));
  };
  const [uploading, setUploading] = useState(0);
  const [upErr, setUpErr] = useState('');
  const [media, setMedia] = useState<MediaLink[]>(init.media);
  const [mUrl, setMUrl] = useState('');
  const [desc, setDesc] = useState(init.description);
  const [iaBusy, setIaBusy] = useState(false);
  const [iaMsg, setIaMsg] = useState('');
  const [prevDesc, setPrevDesc] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  async function mejorar() {
    const f = formRef.current;
    if (!f) return;
    setIaBusy(true); setIaMsg('');
    try {
      const fd = new FormData(f);
      fd.set('description', desc);
      const r = await mejorarDescripcion(fd);
      if (r.error) setIaMsg(r.error);
      else if (r.text) { setPrevDesc(desc); setDesc(r.text); setIaMsg(r.via === 'ia' ? 'Listo. Revisala y cambiá lo que quieras antes de guardar.' : 'Listo (versión automática sin IA). Revisala antes de guardar.'); }
    } catch { setIaMsg('No se pudo mejorar ahora. Probá de nuevo en un rato.'); }
    setIaBusy(false);
  }
  const [title, setTitle] = useState(init.title);
  const [drag, setDrag] = useState(false);
  const [price, setPrice] = useState(init.price ? String(init.price) : '');
  const [cur, setCur] = useState(init.currency || (init.op === 'venta' ? 'USD' : 'ARS'));
  const fileRef = useRef<HTMLInputElement>(null);
  const z = ZONES.find((x) => x.id === zona);

  const score = useMemo(() => {
    let q = Math.min(photos.length, 12) * 4;
    if (desc.length > 120) q += 15; else if (desc.length > 30) q += 7;
    q += 8 + 7 + 5 + (price ? 7 : 0);
    if (media.length) q += 10;
    return Math.min(100, q);
  }, [photos.length, desc.length, media.length, price]);

  async function upload(files: FileList | File[]) {
    setUpErr('');
    const list = Array.from(files).filter((f) => f.type.startsWith('image/')).slice(0, 30 - photos.length);
    setUploading((n) => n + list.length);
    for (const f of list) {
      const fd = new FormData();
      fd.append('file', await shrink(f), f.name);
      // El super admin sube las fotos a la carpeta del negocio dueño de la propiedad.
      if (admin && init.id) fd.append('listing', String(init.id));
      const r = await fetch('/api/panel/photo', { method: 'POST', body: fd }).catch(() => null);
      if (r?.ok) {
        const { url } = await r.json();
        setPhotos((p) => [...p, url]);
      } else setUpErr(r ? await r.text() : 'No se pudo subir una foto. Revisá la conexión.');
      setUploading((n) => n - 1);
    }
  }
  const move = (i: number, d: number) =>
    setPhotos((p) => {
      const n = [...p];
      const j = i + d;
      if (j < 0 || j >= n.length) return p;
      [n[i], n[j]] = [n[j], n[i]];
      return coversFirst(n, (x) => !!meta[x]?.cover);
    });
  const addMedia = () => {
    const u = mUrl.trim();
    if (!/^https:\/\/\S+$/.test(u)) return setUpErr('Pegá un link completo que empiece con https://');
    setMedia((m) => [...m, { url: u }]);
    setMUrl('');
    setUpErr('');
  };
  const caption = `${title || 'Nueva propiedad'} en ${init.barrio || z?.name || ''} · ${cur === 'USD' ? 'USD' : '$'} ${Number(price || 0).toLocaleString('es-AR')}${op === 'alquiler' ? '/mes' : op === 'temporario' ? '/noche' : ''}. Mirá la ficha completa en inmoya (link en bio) #mendoza #${(z?.name || 'mendoza').toLowerCase().replace(/\s/g, '')} #${op === 'venta' ? 'enventa' : 'enalquiler'}`;

  return (
    <form ref={formRef} action={action} className="ap-main">
      {init.id && <input type="hidden" name="id" value={init.id} />}
      <input type="hidden" name="photos" value={JSON.stringify(photos)} />
      <input type="hidden" name="photo_meta" value={JSON.stringify(Object.fromEntries(photos.filter((u) => meta[u]).map((u) => [u, meta[u]])))} />
      <input type="hidden" name="media" value={JSON.stringify(media)} />
      {init.source && <input type="hidden" name="source" value={init.source} />}

      <div className="two">
        <div className="ap-main">
          <section className="card">
            <h2>Lo básico</h2>
            <div className="chips" role="radiogroup" aria-label="Operación">
              {[['venta', 'Venta'], ['alquiler', 'Alquiler'], ['temporario', 'Temporario (por noche)']].map(([v, l]) => (
                <label key={v}><input type="radio" name="op" value={v} checked={op === v} onChange={() => { setOp(v); setCur(v === 'venta' ? 'USD' : 'ARS'); }} /><span>{l}</span></label>
              ))}
            </div>
            <div className="f2">
              <label className="fld"><span>Tipo</span>
                <select className="inp" name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>
                  {GROUPS.map((g) => <optgroup key={g.id} label={g.name}>{TIPOS.filter((t) => t.group === g.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
                </select>
              </label>
              <label className="fld" style={{ gridColumn: 'span 2' }}><span>Título <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span>
                <input className="inp" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} placeholder="Ej.: Casa con pileta y vista a la cordillera" />
              </label>
            </div>
            <div className="f2">
              <label className="fld"><span>Zona</span>
                <select className="inp" name="zona" value={zona} onChange={(e) => setZona(e.target.value)} required>
                  <option value="" disabled>Elegí…</option>
                  {liveRegions().filter((r) => !regions || regions.includes(r.region.slug) || ZONES.some((x) => x.id === init.zona && x.region === r.region.slug)).map((r) => <optgroup key={r.region.slug} label={r.region.name}>{ZONES.filter((x) => x.region === r.region.slug && (!offZones.includes(x.id) || x.id === init.zona)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
                </select>
              </label>
              <label className="fld"><span>Barrio</span>
                <input className="inp" name="barrio" defaultValue={init.barrio} list="barrios" maxLength={60} />
                <datalist id="barrios">{z?.barrios.filter((b) => !offBarrios.includes(`${z.id}|${b}`)).map((b) => <option key={b} value={b} />)}</datalist>
              </label>
              <label className="fld"><span>Calle y altura</span>
                <input className="inp" name="calle" defaultValue={init.calle} maxLength={90} placeholder="Opcional · se muestra sin el número exacto si querés" />
              </label>
            </div>
            <MapPicker zona={zona} lat={init.attrs?.pin ? init.lat ?? null : null} lon={init.attrs?.pin ? init.lon ?? null : null} near={init.lat && init.lon ? [init.lat, init.lon] : null} />
            <div className="f2">
              <label className="fld"><span>{op === 'temporario' ? 'Precio por noche' : op === 'alquiler' ? 'Precio por mes' : 'Precio'}</span>
                <input className="inp" name="price" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, ''))} placeholder={op === 'venta' ? '185000' : op === 'temporario' ? '60000' : '650000'} />
              </label>
              <label className="fld"><span>Moneda</span>
                <select className="inp" name="currency" value={cur} onChange={(e) => setCur(e.target.value)}><option value="USD">Dólares</option><option value="ARS">Pesos</option></select>
                {((op === 'venta' && cur === 'ARS') || (op !== 'venta' && cur === 'USD')) && <small>Lo mostramos en {op === 'venta' ? 'dólares' : 'pesos'} al cambio de referencia, con la otra moneda al lado.</small>}
              </label>
              {op !== 'temporario' && <label className="fld"><span>Expensas ($/mes)</span><input className="inp" name="exp" inputMode="numeric" defaultValue={init.exp || ''} /></label>}
            </div>
          </section>
          {op === 'temporario' && <TempFields id={init.id} a0={a0} />}

          <section className="card">
            <div className="row sb"><h2>Fotos</h2><span className="small muted">{photos.length}/30 · {covers.length ? `${covers.length} de portada` : 'sin portada marcada'}</span></div>
            <p className="small muted" style={{ margin: '-4px 0 10px' }}>Tocá la ☆ de hasta {MAX_PORTADA} fotos para que vayan arriba de la ficha. Si no marcás ninguna, va la primera. Todas las fotos aparecen en la galería de la ficha.</p>
            <div
              className={'slot' + (drag ? ' drag' : '')}
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
            >
              <div><b>Arrastrá tus fotos acá o tocá para elegirlas</b><br /><span className="small">Las optimizamos solas: quedan livianas y nítidas en cualquier pantalla.</span></div>
            </div>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
            <PhotoSorter photos={photos} setPhotos={setPhotos} meta={meta} setMeta={setMeta} onCover={toggleCover} uploading={uploading} />
          </section>

          {ax.length > 0 && (
            <section className="card" key={'ax-' + td.group + tipo}>
              <h2>Datos de {td.plural}</h2>
              <p className="small muted" style={{ marginTop: -6 }}>Con estos datos aparece en los filtros propios de {td.plural}.</p>
              <div className="f2">
                {ax.filter((d) => d.type !== 'bool').map((d) => (
                  <label className="fld" key={d.k}><span>{d.label}{d.unit && d.unit !== '$' ? ` (${d.unit})` : d.unit === '$' ? ' ($/mes)' : ''}</span>
                    {d.type === 'select'
                      ? <select className="inp" name={'a_' + d.k} defaultValue={String(a0[d.k] ?? '')}><option value="">Elegí…</option>{d.options!.map((o) => <option key={o}>{o}</option>)}</select>
                      : <input className="inp" name={'a_' + d.k} inputMode={d.type === 'num' ? 'decimal' : undefined} defaultValue={a0[d.k] != null ? String(a0[d.k]) : ''} placeholder={d.hint} maxLength={120} />}
                  </label>
                ))}
              </div>
              <div className="chips">
                {ax.filter((d) => d.type === 'bool').map((d) => (
                  <label key={d.k}><input type="checkbox" name={'a_' + d.k} defaultChecked={!!a0[d.k]} /><span>{d.label}</span></label>
                ))}
              </div>
            </section>
          )}

          <section className="card">
            <h2>{td.rooms ? 'Medidas y ambientes' : 'Medidas'}</h2>
            <div className="f2">
              {([['m2', td.group === 'terreno' ? 'm² construidos (si hay)' : 'm² cubiertos', init.m2, true], ['m2t', td.group === 'terreno' ? 'm² del terreno' : 'm² totales', init.m2t, true], ['amb', 'Ambientes', init.amb, td.rooms], ['dorms', 'Dormitorios', init.dorms, td.rooms || td.group === 'campo'], ['baths', 'Baños', init.baths, td.group !== 'terreno'], ['antig', 'Antigüedad (años)', init.antig, td.group !== 'terreno'], ['piso', 'Piso (deptos)', init.piso, tipo === 'Depto' || tipo === 'Oficina']] as const).filter((x) => x[3]).map(([n, l, v]) => (
                <label className="fld" key={n}><span>{l}</span><input className="inp" name={n} inputMode="numeric" defaultValue={v || ''} /></label>
              ))}
              {(td.rooms || td.group === 'comercial') && (
                <label className="fld"><span>Cochera</span>
                  <select className="inp" name="cochera_tipo" defaultValue={cocheraTipo(init.cochera, init.attrs?.coch)}>{COCHERAS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                </label>
              )}
              <label className="fld"><span>Calefacción</span>
                <select className="inp" name="calef" defaultValue={init.calef || 'Gas natural'}>{['Gas natural', 'Losa radiante', 'Eléctrica', 'Leña', 'Sin calefacción'].map((x) => <option key={x}>{x}</option>)}</select>
              </label>
              {td.rooms && (
                <div className="fld cap-fld">
                  <span>Ideal para (personas)</span>
                  <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <input className="inp" name="cap_min" inputMode="numeric" defaultValue={Number(init.attrs?.cap_min) || ''} placeholder="desde" aria-label="Desde cuántas personas" />
                    <input className="inp" name="cap_max" inputMode="numeric" defaultValue={Number(init.attrs?.cap_max) || ''} placeholder="hasta" aria-label="Hasta cuántas personas" />
                  </div>
                  <small className="tiny muted">Vacío = lo calculamos por dormitorios, m² y baños.</small>
                </div>
              )}
              <label className="fld"><span>Orientación</span>
                <select className="inp" name="orient" defaultValue={normOrient(init.orient)}><option value="">Sin dato</option>{ORIENTS.map((x) => <option key={x}>{x}</option>)}</select>
              </label>
            </div>
            <div className="chips">
              {FEATS.map(([k, l]) => (
                <label key={k}><input type="checkbox" name={'f_' + k} defaultChecked={!!init.feats[k]} /><span>{l}</span></label>
              ))}
            </div>
            <label className="fld"><span>Descripción</span>
              <textarea className="inp" name="description" rows={5} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={5000} placeholder="Contá lo que no se ve en las fotos: el barrio, la luz, qué tiene cerca…" />
              <small>{desc.length} caracteres{desc.length < 120 ? ' · con más de 120 el aviso aparece antes' : ''}</small>
            </label>
            <div className="row ia-row">
              <button type="button" className="btn sm btn-mint" onClick={mejorar} disabled={iaBusy}>{iaBusy ? 'Mejorando…' : '✨ Mejorar descripción'}</button>
              {prevDesc !== null && <button type="button" className="btn sm btn-line" onClick={() => { setDesc(prevDesc); setPrevDesc(null); setIaMsg(''); }}>Deshacer</button>}
              {iaMsg && <small className="muted">{iaMsg}</small>}
            </div>
          </section>
        </div>

        <div className="ap-main" style={{ position: 'sticky', top: 80 }}>
          <section className="card">
            <div className="score"><b className="small">Calidad del aviso</b><div className="bar"><i style={{ width: score + '%', background: score > 75 ? 'var(--green)' : score > 50 ? 'var(--gold)' : 'var(--sun)' }} /></div><b className="small">{score}</b></div>
            <p className="small muted" style={{ margin: 0 }}>
              {photos.length < 8 ? `Sumá ${8 - photos.length} fotos más. ` : ''}{!media.length ? 'Un video o reel suma 10 puntos. ' : ''}Los avisos completos aparecen antes en Buscá tu casa.
            </p>
          </section>

          <section className="card">
            <h2>Videos, tours y redes</h2>
            <p className="small muted" style={{ margin: 0 }}>Pegá links de YouTube, reels o posteos de Instagram, TikTok, Vimeo o un tour 360. Se reproducen desde su plataforma: no ocupan espacio en inmoya.</p>
            {media.map((m, i) => (
              <div className="mrow" key={m.url + i}>
                <span className="pill">{parseMedia(m.url).label}</span><span className="u">{m.url.replace(/^https?:\/\/(www\.)?/, '')}</span>
                <button type="button" className="btn sm btn-line" onClick={() => setMedia((x) => x.filter((_, j) => j !== i))}>Quitar</button>
              </div>
            ))}
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <input className="inp" value={mUrl} onChange={(e) => setMUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addMedia())} placeholder="https://www.instagram.com/reel/…" aria-label="Link de video o posteo" />
              <button type="button" className="btn btn-line" onClick={addMedia}>Agregar</button>
            </div>
            <label className="fld"><span>Posteo de Instagram de esta propiedad <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span>
              <input className="inp" name="instagram" defaultValue={init.instagram} placeholder="https://www.instagram.com/p/…" />
            </label>
            <details>
              <summary className="small" style={{ cursor: 'pointer', fontWeight: 600 }}>Texto sugerido para publicarla en Instagram{bizInstagram ? ` (@${bizInstagram})` : ''}</summary>
              <p className="small" style={{ background: 'var(--bg)', borderRadius: 12, padding: 10 }}>{caption}</p>
              <button type="button" className="btn sm btn-line" onClick={() => navigator.clipboard?.writeText(caption)}>Copiar texto</button>
            </details>
          </section>

          {upErr && <div className="err" role="alert">{upErr}</div>}
          {state?.error && <div className="err" role="alert">{state.error}</div>}
          <section className="card">
            {admin ? (
              <>
                <label className="fld"><span>Estado</span>
                  <select className="inp" name="status" defaultValue={init.status ?? 'borrador'}>
                    {[...ADMIN_STATUSES, ...(init.status && !ADMIN_STATUSES.includes(init.status) ? [init.status] : [])].map((s) => <option key={s} value={s}>{STATUS_LABEL[s] ?? s}</option>)}
                  </select>
                </label>
                <div className="row">
                  <button className="btn btn-primary" name="intent" value="admin" disabled={pending || uploading > 0}>{pending ? 'Guardando…' : 'Guardar cambios'}</button>
                </div>
                <span className="small muted">{uploading ? 'Esperá que terminen de subir las fotos.' : `La publica ${bizName}. El cambio queda registrado a nombre del equipo de inmoya.`}</span>
              </>
            ) : (
              <>
                <div className="row">
                  <button className="btn btn-primary" name="intent" value="publish" disabled={pending || uploading > 0}>{init.status === 'activa' ? 'Guardar cambios' : 'Publicar'}</button>
                  {(!init.status || ['borrador', 'rechazada'].includes(init.status)) && <button className="btn btn-line" name="intent" value="draft" disabled={pending || uploading > 0}>Guardar borrador</button>}
                </div>
                <span className="small muted">{uploading ? 'Esperá que terminen de subir las fotos.' : `Publica ${bizName}.`}</span>
              </>
            )}
          </section>
        </div>
      </div>
    </form>
  );
}

/** Temporario: limpieza, mínimo de noches, huéspedes, calendario de Airbnb/Booking y días bloqueados a mano. */
function TempFields({ id, a0 }: { id?: number; a0: Attrs }) {
  const [manual, setManual] = useState<string[]>(() => parseBusy(a0.t_manual).flatMap(([a, z]) => { const out: string[] = []; for (let d = a; d < z; d = addDays(d, 1)) out.push(d); return out; }));
  const synced = parseBusy(a0.t_busy);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  const ourIcs = id && origin ? `${origin}/api/calendario/${id}.ics` : '';
  return (
    <section className="card">
      <h2>Temporario</h2>
      <div className="f2">
        <label className="fld"><span>Limpieza (una vez, $)</span><input className="inp" name="t_limp" inputMode="numeric" defaultValue={Number(a0.t_limp) || ''} placeholder="20000" /></label>
        <label className="fld"><span>Mínimo de noches</span><input className="inp" name="t_min" inputMode="numeric" defaultValue={Number(a0.t_min) || ''} placeholder="2" /></label>
        <label className="fld"><span>Huéspedes máximo</span><input className="inp" name="t_hues" inputMode="numeric" defaultValue={Number(a0.t_hues) || ''} placeholder="4" /></label>
      </div>
      <label className="fld"><span>¿Está en Airbnb, Booking u otro? Link del aviso <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span>
        <input className="inp" name="t_link" type="url" defaultValue={typeof a0.t_link === 'string' ? a0.t_link : ''} placeholder="https://www.airbnb.com.ar/rooms/..." />
      </label>
      <label className="fld"><span>Calendario para sincronizar (iCal) <span className="muted" style={{ fontWeight: 400 }}>(opcional)</span></span>
        <input className="inp" name="t_ical" type="url" defaultValue={typeof a0.t_ical === 'string' ? a0.t_ical : ''} placeholder="https://www.airbnb.com/calendar/ical/....ics" />
        <small>En Airbnb: Calendario → Disponibilidad → Conectar calendarios → Exportar. En Booking: Tarifas y disponibilidad → Sincronizar calendarios → Exportar. Lo actualizamos todos los días.</small>
        {a0.t_err ? <small style={{ color: 'var(--warn)' }}>No pudimos leer el calendario: {String(a0.t_err)}</small> : a0.t_sync ? <small>✓ Sincronizado: {synced.length} reservas traídas.</small> : null}
      </label>
      {ourIcs && (
        <div className="fld">
          <span>Y al revés: pegá este link en Airbnb o Booking para que se bloqueen allá los días que marcás acá</span>
          <div className="row" style={{ gap: 8 }}>
            <input className="inp" readOnly value={ourIcs} onFocus={(e) => e.target.select()} style={{ flex: 1 }} />
            <button type="button" className="btn btn-line sm" onClick={() => { navigator.clipboard?.writeText(ourIcs); setCopied(true); }}>{copied ? 'Copiado' : 'Copiar'}</button>
          </div>
        </div>
      )}
      <div className="fld">
        <span>Tocá los días que ya están ocupados (los de Airbnb/Booking aparecen solos)</span>
        <TempCalendar busy={[...synced, ...daysToRanges(manual)]} manual={manual} onToggle={(d) => setManual((m) => (m.includes(d) ? m.filter((x) => x !== d) : [...m, d].sort()))} />
        <input type="hidden" name="t_manual" value={busyToStr(daysToRanges(manual))} />
      </div>
    </section>
  );
}
