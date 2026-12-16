'use client';
import { useActionState, useState } from 'react';
import { addSiteReview } from '@/lib/server/actions/opiniones';
import { DID } from '@/lib/opiniones';

/** Formulario para dejar una opinión de inmoya. Entra pendiente: la publica el super admin. */
export function OpinionForm({ name = '', hasAccount = false, did: did0 = '' }: { name?: string; hasAccount?: boolean; did?: string }) {
  const [stars, setStars] = useState(0);
  const [did, setDid] = useState(DID.some((d) => d.id === did0) ? did0 : '');
  const [st, action, pending] = useActionState(addSiteReview, undefined);
  if (st?.ok) return <p className="okmsg">¡Gracias! Tu opinión se publica apenas la revisemos. Nos ayuda un montón a mejorar.</p>;
  return (
    <form action={action} className="resena-form op-form">
      <input type="hidden" name="stars" value={stars} />
      <input type="hidden" name="did" value={did} />
      <input name="web" tabIndex={-1} autoComplete="off" className="hp" aria-hidden="true" />
      <fieldset className="op-fs">
        <legend>¿Qué hiciste con inmoya?</legend>
        <div className="chips">
          {DID.map((d) => (
            <button key={d.id} type="button" className="chip" aria-pressed={did === d.id} onClick={() => setDid(d.id)}>
              <span aria-hidden="true">{d.icon}</span> {d.label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="op-fs">
        <legend>¿Cómo te fue?</legend>
        <div className="stars-pick" role="radiogroup" aria-label="Puntaje">
          {[1, 2, 3, 4, 5].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={`${i} ${i === 1 ? 'estrella' : 'estrellas'}`} className={i <= stars ? 'on' : ''} onClick={() => setStars(i)}>★</button>
          ))}
        </div>
      </fieldset>
      <textarea className="inp" name="text" rows={4} maxLength={1500} required
        placeholder="Contá tu experiencia: qué buscabas, cómo te resultó el sitio, la app, la atención, qué mejorarías…" />
      <div className="f2">
        <input className="inp" name="name" placeholder="Tu nombre (como querés que salga)" maxLength={60} defaultValue={name} required />
        <input className="inp" name="place" placeholder="Barrio o ciudad (opcional)" maxLength={60} />
      </div>
      {!hasAccount && <input className="inp" name="contact" placeholder="Mail o WhatsApp (no se publica, solo por si te escribimos)" maxLength={120} required />}
      {st?.error && <p className="err small">{st.error}</p>}
      <div className="row" style={{ gap: 8, alignItems: 'center' }}>
        <button className="btn btn-primary" disabled={pending || !stars || !did}>{pending ? 'Enviando…' : 'Enviar opinión'}</button>
        {(!stars || !did) && <span className="tiny muted">Elegí qué hiciste y las estrellas.</span>}
      </div>
      <p className="tiny muted" style={{ margin: 0 }}>Leemos cada opinión antes de publicarla, sean buenas o malas: solo sacamos insultos, datos personales o publicidad. {hasAccount ? 'Va con tu cuenta, así sale con el sello “Con cuenta”.' : 'Tu mail o WhatsApp no se muestra.'}</p>
    </form>
  );
}
