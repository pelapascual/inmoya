import { didOf, monthYear, type SiteReview } from '@/lib/opiniones';

export const StarsLine = ({ n, size = 16 }: { n: number; size?: number }) => (
  <span className="stars-row" aria-label={`${n.toLocaleString('es-AR', { maximumFractionDigits: 1 })} de 5 estrellas`} style={{ fontSize: size }}>
    {[1, 2, 3, 4, 5].map((i) => <span key={i} aria-hidden="true" className={i <= Math.round(n) ? 'on' : ''}>★</span>)}
  </span>
);

/** Una opinión de inmoya, como se ve en la portada y en /opiniones. */
export function OpinionCard({ r, clamp }: { r: SiteReview; clamp?: boolean }) {
  const d = didOf(r.did);
  return (
    <article className="op-card">
      <div className="op-top">
        <StarsLine n={r.stars} size={15} />
        <span className="op-did"><span aria-hidden="true">{d.icon}</span> {d.label}</span>
      </div>
      <p className={clamp ? 'op-text clamp' : 'op-text'}>{r.text}</p>
      <div className="op-who">
        <span className="op-av" aria-hidden="true">{r.name.trim().slice(0, 1).toUpperCase()}</span>
        <span>
          <b>{r.name}</b>{r.verified ? <span className="op-ok" title="Dejó la opinión con su cuenta de inmoya"> ✓ Con cuenta</span> : null}
          <span className="tiny muted" style={{ display: 'block' }}>{[r.place, monthYear(r.ts)].filter(Boolean).join(' · ')}</span>
        </span>
      </div>
      {r.reply && !clamp && <p className="small op-reply"><b>Respuesta de inmoya:</b> {r.reply}</p>}
    </article>
  );
}
