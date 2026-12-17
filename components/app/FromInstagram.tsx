'use client';
import { useState } from 'react';
import { ListingForm, type ListingInit } from './ListingForm';
import { parseCaption } from '@/lib/caption-parse';

// "¿Ya la publicaste en Instagram?": la inmobiliaria pega el texto del posteo y Moya completa la ficha.
// No le pide nada a Instagram: solo lee el texto pegado. Las fotos se suben igual que siempre.

export function FromInstagram({ init: base, bizInstagram, bizName, offZones, offBarrios, regions }: { init: ListingInit; bizInstagram: string | null; bizName: string; offZones?: string[]; offBarrios?: string[]; regions?: string[] }) {
  const [init, setInit] = useState(base);
  const [n, setN] = useState(0);
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [got, setGot] = useState<string[] | null>(null);
  const [open, setOpen] = useState(true);

  function fill() {
    const r = parseCaption(text);
    const ig = /^https:\/\/(www\.)?instagram\.com\/(p|reel)\/[\w-]+/.test(link.trim()) ? link.trim() : '';
    const op = r.op ?? base.op;
    setInit({
      ...base,
      op,
      tipo: r.tipo ?? base.tipo,
      zona: r.zona ?? base.zona,
      barrio: r.barrio ?? base.barrio,
      price: r.price ?? base.price,
      currency: r.currency ?? (op === 'venta' ? 'USD' : 'ARS'),
      m2: r.m2 ?? base.m2,
      m2t: r.m2t ?? r.m2 ?? base.m2t,
      dorms: r.dorms ?? base.dorms,
      baths: r.baths ?? base.baths,
      cochera: r.cochera ?? base.cochera,
      amb: r.dorms != null ? r.dorms + 1 : base.amb,
      feats: { ...base.feats, ...r.feats },
      description: r.description || base.description,
      instagram: ig || base.instagram,
      media: ig && /\/reel\//.test(ig) ? [{ url: ig }] : base.media,
    });
    setN((x) => x + 1);
    setGot(r.got);
    setOpen(false);
  }

  return (
    <>
      <section className="card fig">
        <div className="row sb">
          <div className="row">
            <div className="av" style={{ background: 'linear-gradient(45deg,#F9CE34,#EE2A7B,#6228D7)', color: '#fff' }}>IG</div>
            <div>
              <b>¿Ya la publicaste en Instagram?</b>
              <br />
              <span className="small muted">Pegá el texto del posteo y Moya completa la ficha por vos.</span>
            </div>
          </div>
          {!open && <button type="button" className="btn sm btn-line" onClick={() => setOpen(true)}>Pegar otro</button>}
        </div>
        {open && (
          <>
            <textarea className="inp" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Ej.: 🏡 VENTA · Casa en Chacras de Coria\n3 dormitorios, 2 baños, cochera\nLote de 600 m², 210 m² cubiertos. Pileta y quincho.\nU$S 185.000 · Apta crédito'} aria-label="Texto del posteo de Instagram" style={{ fontFamily: 'inherit' }} />
            <input className="inp" value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link del posteo o reel (opcional): https://www.instagram.com/p/…" aria-label="Link del posteo" />
            <div className="row">
              <button type="button" className="btn btn-primary" disabled={text.trim().length < 10} onClick={fill}>Completar con Moya</button>
              <span className="small muted">Después revisás todo antes de publicar.</span>
            </div>
          </>
        )}
        {got && (
          <p className="okmsg" style={{ margin: 0 }} role="status">
            {got.length ? <>Moya entendió: <b>{got.join(' · ')}</b>. Revisá los datos, completá lo que falte y subí las fotos.</> : 'Moya no encontró datos en ese texto: completalos a mano. La descripción ya quedó cargada.'}
          </p>
        )}
      </section>
      <ListingForm key={n} init={init} bizInstagram={bizInstagram} bizName={bizName} offZones={offZones} offBarrios={offBarrios} regions={regions} />
    </>
  );
}
