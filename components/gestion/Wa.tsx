import { sendWhatsApp } from '@/lib/server/actions/gestion';

/** Botón que anota el mensaje en el historial y abre WhatsApp con el texto listo. */
export function WaButton({ person, phone, contract, kind, text, back, label = 'WhatsApp', small = true }: {
  person: number | null; phone: string | null; contract?: number | null; kind: string; text: string; back: string; label?: string; small?: boolean;
}) {
  if (!person || !phone) return <span className="small muted" title="Cargale el WhatsApp a esta persona">Sin WhatsApp</span>;
  return (
    <form action={sendWhatsApp}>
      <input type="hidden" name="person_id" value={person} />
      {contract ? <input type="hidden" name="contract_id" value={contract} /> : null}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="text" value={text} />
      <input type="hidden" name="back" value={back} />
      <button className={`btn gwa${small ? ' sm' : ''}`} title={text}>{label}</button>
    </form>
  );
}

export const StatePill = ({ s }: { s: string }) => (
  <span className={s === 'pagado' ? 'pill' : s === 'vencido' ? 'pill b' : s === 'parcial' ? 'pill w' : 'pill n'}>
    {s === 'pagado' ? 'Pagado' : s === 'vencido' ? 'Vencido' : s === 'parcial' ? 'Pago parcial' : 'Pendiente'}
  </span>
);
