'use client';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { POST_COLORS, POST_SIZE, isHex, type PostFmt } from '@/lib/posteo';
import { saveBrandColor, saveLogo } from '@/lib/server/actions/posteo';

// Arma la imagen para Instagram (posteo o historia) y el texto con hashtags, listos para descargar,
// copiar o, desde el celu, compartir directo a Instagram.

export function PostStudio(p: { id: number; photos: string[]; color: string; logo: string | null; caption: string; bioUrl: string }) {
  const [fmt, setFmt] = useState<PostFmt>('feed');
  const [foto, setFoto] = useState(0);
  const [color, setColor] = useState(p.color);
  const [brand, setBrand] = useState(true);
  const [logo, setLogo] = useState(p.logo);
  const [caption, setCaption] = useState(p.caption);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [canShare, setCanShare] = useState(false);
  const [, start] = useTransition();

  const src = useMemo(() => {
    const q = new URLSearchParams({ f: fmt, foto: String(foto), c: color, marca: brand ? '1' : '0', v: logo ?? '' });
    return `/api/panel/posteo/${p.id}?${q}`;
  }, [p.id, fmt, foto, color, brand, logo]);

  useEffect(() => setLoading(true), [src]);
  useEffect(() => {
    try {
      setCanShare(!!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }));
    } catch {}
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(''), 2600);
    return () => clearTimeout(t);
  }, [msg]);

  const pickColor = (c: string) => {
    setColor(c);
    start(() => saveBrandColor(c));
  };

  async function copy(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(ok);
    } catch {
      setMsg('No se pudo copiar: mantené apretado el texto y copialo a mano.');
    }
  }

  async function share() {
    try {
      const r = await fetch(src);
      const file = new File([await r.blob()], `inmoya-${fmt}.jpg`, { type: 'image/jpeg' });
      await navigator.clipboard?.writeText(caption).catch(() => {});
      await navigator.share({ files: [file], text: caption });
    } catch {}
  }

  async function uploadLogo(f?: File) {
    if (!f) return;
    const fd = new FormData();
    fd.append('file', f, f.name);
    setMsg('Subiendo logo…');
    const r = await fetch('/api/panel/photo', { method: 'POST', body: fd }).catch(() => null);
    if (!r?.ok) return setMsg(r ? await r.text() : 'No se pudo subir. Revisá la conexión.');
    const { url } = await r.json();
    await saveLogo(url);
    setLogo(url);
    setMsg('Logo guardado');
  }

  const { w, h } = POST_SIZE[fmt];

  return (
    <div className="two pst">
      <section className="card pst-prev" aria-label="Vista previa">
        <div className="chips" role="radiogroup" aria-label="Formato">
          {(Object.keys(POST_SIZE) as PostFmt[]).map((f) => (
            <button key={f} type="button" className="chip" role="radio" aria-checked={fmt === f} aria-pressed={fmt === f} onClick={() => setFmt(f)}>{POST_SIZE[f].label}</button>
          ))}
        </div>
        <div className="pst-frame" style={{ aspectRatio: `${w} / ${h}`, maxWidth: fmt === 'historia' ? 340 : 460 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="Vista previa de la imagen para Instagram" onLoad={() => setLoading(false)} onError={() => setLoading(false)} style={{ opacity: loading ? 0.45 : 1 }} />
          {loading && <span className="pst-wait">Armando la imagen…</span>}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'center' }}>
          {canShare && <button type="button" className="btn btn-primary" onClick={share}>Compartir en Instagram</button>}
          <a className={`btn ${canShare ? 'btn-line' : 'btn-primary'}`} href={src + '&dl=1'} download>Descargar imagen</a>
        </div>
        {canShare && <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>Al compartir, el texto queda copiado: pegalo en Instagram.</p>}
      </section>

      <div className="ap-main">
        <section className="card">
          <h2>Diseño</h2>
          {p.photos.length > 1 && (
            <>
              <span className="small" style={{ fontWeight: 600 }}>Foto</span>
              <div className="pst-photos">
                {p.photos.map((ph, i) => (
                  <button key={ph} type="button" aria-pressed={foto === i} aria-label={`Foto ${i + 1}`} onClick={() => setFoto(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ph + '-800.webp'} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </>
          )}
          {!p.photos.length && <p className="small muted" style={{ margin: 0 }}>Esta propiedad no tiene fotos: la imagen sale con un fondo de color. Con una foto queda mucho mejor.</p>}
          <span className="small" style={{ fontWeight: 600 }}>Color de tu marca</span>
          <div className="pst-colors">
            {POST_COLORS.map((c) => (
              <button key={c} type="button" aria-pressed={color === c} aria-label={`Color ${c}`} style={{ background: c }} onClick={() => pickColor(c)} />
            ))}
            <label className="pst-custom" title="Otro color">
              <input type="color" value={color} onChange={(e) => isHex(e.target.value) && setColor(e.target.value)} onBlur={(e) => pickColor(e.target.value)} aria-label="Elegir otro color" />
              <span>Otro</span>
            </label>
          </div>
          <span className="small" style={{ fontWeight: 600 }}>Tu logo</span>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo + '-800.webp'} alt="Logo" style={{ width: 48, height: 48, objectFit: 'contain', borderRadius: 12, background: '#fff', border: '1px solid var(--line)' }} />
            )}
            <label className="btn sm btn-line" style={{ cursor: 'pointer' }}>
              {logo ? 'Cambiar logo' : 'Subir logo'}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => uploadLogo(e.target.files?.[0])} />
            </label>
            {logo && <button type="button" className="btn sm btn-line" onClick={() => start(async () => { await saveLogo(null); setLogo(null); })}>Usar iniciales</button>}
          </div>
          <label className="row small" style={{ gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={brand} onChange={(e) => setBrand(e.target.checked)} /> Mostrar “en inmoya” al pie
          </label>
        </section>

        <section className="card">
          <div className="row sb"><h2 style={{ margin: 0 }}>Texto del posteo</h2><button type="button" className="btn sm btn-mint" onClick={() => copy(caption, 'Texto copiado')}>Copiar texto</button></div>
          <textarea className="inp" value={caption} onChange={(e) => setCaption(e.target.value)} rows={12} aria-label="Texto para Instagram" style={{ fontFamily: 'inherit', resize: 'vertical' }} />
          <p className="small muted" style={{ margin: 0 }}>Podés cambiarlo antes de copiar. Los hashtags ya están pensados para Mendoza.</p>
        </section>

        <section className="card">
          <h2>Tu link para la bio</h2>
          <p className="small muted" style={{ margin: 0 }}>Todas tus propiedades y tu WhatsApp en una sola página. Ponelo en tu perfil de Instagram así el posteo dice “link en la bio” y te escriben directo.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <code className="pst-url">{p.bioUrl.replace(/^https?:\/\//, '')}</code>
            <button type="button" className="btn sm btn-line" onClick={() => copy(p.bioUrl, 'Link copiado')}>Copiar link</button>
            <a className="btn sm btn-line" href={p.bioUrl} target="_blank" rel="noopener">Ver</a>
          </div>
        </section>
      </div>
      {msg && <div className="toast" role="status">{msg}</div>}
    </div>
  );
}
