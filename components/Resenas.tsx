'use client';
import { useActionState, useEffect, useState } from 'react';
import { addReview } from '@/lib/server/actions/resenas';

type R = { id: number; stars: number; name: string; text: string; reply: string | null; ts: number };

export const Stars = ({ n, size = 16 }: { n: number; size?: number }) => (
  <span className="stars-row" aria-label={`${n} de 5 estrellas`} style={{ fontSize: size }}>
    {[1, 2, 3, 4, 5].map((i) => <span key={i} aria-hidden="true" className={i <= Math.round(n) ? 'on' : ''}>★</span>)}
  </span>
);

/** Opiniones de una propiedad real: las publicadas y el formulario para dejar una (entra pendiente de aprobación). */
export function Resenas({ propId }: { propId: number }) {
  const [list, setList] = useState<R[] | null>(null);
  const [open, setOpen] = useState(false);
  const [stars, setStars] = useState(0);
  const [st, action, pending] = useActionState(addReview, undefined);
  useEffect(() => {
    fetch(`/api/resenas?id=${propId}`).then((r) => r.json()).then(setList).catch(() => setList([]));
  }, [propId]);
  const avg = list?.length ? list.reduce((s, r) => s + r.stars, 0) / list.length : 0;
  return (
    <div className="resenas">
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0, fontSize: 17 }}>Opiniones {list?.length ? <span className="small muted">· <Stars n={avg} size={14} /> {avg.toFixed(1)} ({list.length})</span> : null}</h3>
        {!open && !st?.ok && <button type="button" className="btn sm btn-line" onClick={() => setOpen(true)}>Dejar mi opinión</button>}
      </div>
      {list && !list.length && !open && <p className="small muted" style={{ margin: '6px 0 0' }}>Todavía no hay opiniones. ¿La visitaste o te alojaste? Contá cómo te fue.</p>}
      {list?.map((r) => (
        <div key={r.id} className="resena">
          <div className="row" style={{ gap: 8 }}><Stars n={r.stars} size={14} /><b className="small">{r.name}</b><span className="tiny muted">{new Date(r.ts).toLocaleDateString('es-AR', { month: 'short', year: 'numeric' })}</span></div>
          <p className="small" style={{ margin: '4px 0 0' }}>{r.text}</p>
          {r.reply && <p className="small resena-reply"><b>Respuesta:</b> {r.reply}</p>}
        </div>
      ))}
      {st?.ok && <p className="okmsg small">¡Gracias! Tu opinión se publica apenas la revisemos.</p>}
      {open && !st?.ok && (
        <form action={action} className="resena-form">
          <input type="hidden" name="prop" value={propId} />
          <input type="hidden" name="stars" value={stars} />
          <input name="web" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
          <div className="stars-pick" role="radiogroup" aria-label="Puntaje">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={`${i} ${i === 1 ? 'estrella' : 'estrellas'}`} className={i <= stars ? 'on' : ''} onClick={() => setStars(i)}>★</button>
            ))}
          </div>
          <div className="f2">
            <input className="inp" name="name" placeholder="Tu nombre" maxLength={60} required />
            <input className="inp" name="contact" placeholder="Mail o WhatsApp (no se publica)" maxLength={120} required />
          </div>
          <textarea className="inp" name="text" rows={3} maxLength={1200} placeholder="¿Cómo te fue? La atención, la casa, el barrio…" required />
          {st?.error && <p className="err small">{st.error}</p>}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary" disabled={pending || !stars}>{pending ? 'Enviando…' : 'Enviar opinión'}</button>
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Revisamos cada opinión antes de publicarla. Tu mail o WhatsApp no se muestra.</p>
        </form>
      )}
    </div>
  );
}
