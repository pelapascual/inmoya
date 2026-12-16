import Link from 'next/link';
import { linkPerson, unlinkPerson } from '@/lib/server/actions/gestion';
import { ROLES, roleLabel } from '@/lib/gestion';
import type { GLink } from '@/lib/server/gestion';

type Opt = { id: number; name: string; role?: string };

/** Lista de personas vinculadas a una propiedad (o propiedades vinculadas a una persona) con el formulario para sumar más. */
export function LinksCard({ links, mode, back, unit, person, people = [], units = [], role }: {
  links: GLink[]; mode: 'unit' | 'person'; back: string; unit?: number; person?: number; people?: Opt[]; units?: Opt[]; role?: string;
}) {
  const how = (l: GLink) => (l.how === 'dueño' ? 'Dueño principal' : l.how === 'contrato' ? 'Por el contrato vigente' : l.note || 'Vinculado a mano');
  return (
    <section className="card">
      <h2>{mode === 'unit' ? 'Personas vinculadas' : 'Propiedades vinculadas'}</h2>
      {!links.length && <p className="small muted" style={{ margin: 0 }}>{mode === 'unit' ? 'Todavía no hay nadie vinculado. Sumá al propietario, al inquilino, al garante o a quien necesites.' : 'Todavía no está vinculado a ninguna propiedad.'}</p>}
      <div className="gtodo">
        {links.map((l) => (
          <div key={l.key}>
            <div className="what"><div>
              <b>{mode === 'unit' ? <Link href={`/gestion/personas/${l.person_id}`}>{l.name}</Link> : <Link href={`/gestion/propiedades/${l.unit_id}`}>{l.unit}</Link>}</b>
              <span>{roleLabel(l.role)} · {how(l)}{mode === 'unit' && l.whatsapp ? ` · ${l.whatsapp}` : ''}</span>
            </div></div>
            <div className="ginline">
              {l.how === 'contrato' ? (
                <Link className="btn btn-line sm" href={`/gestion/contratos/${l.contract_id}`}>Ver contrato</Link>
              ) : (
                <form action={unlinkPerson}>
                  <input type="hidden" name="back" value={back} />
                  {l.link_id ? <input type="hidden" name="link" value={l.link_id} /> : <input type="hidden" name="owner_of" value={l.unit_id} />}
                  <button className="btn btn-line sm" aria-label={`Desvincular a ${l.name} de ${l.unit}`}>Desvincular</button>
                </form>
              )}
            </div>
          </div>
        ))}
      </div>
      <details className="gmore" open={!links.length}>
        <summary>{mode === 'unit' ? 'Vincular a una persona' : 'Vincular a una propiedad'}</summary>
        <form action={linkPerson} style={{ display: 'grid', gap: 14 }}>
          <input type="hidden" name="back" value={back} />
          {unit && <input type="hidden" name="unit" value={unit} />}
          {person && <input type="hidden" name="person" value={person} />}
          <div className="f2">
            {mode === 'unit' ? (
              <label className="fld"><span>Persona</span>
                <select className="inp" name="person" defaultValue="">
                  <option value="">Una nueva (escribila abajo)</option>
                  {ROLES.map((r) => {
                    const of = people.filter((p) => p.role === r.id);
                    return of.length ? <optgroup key={r.id} label={r.plural}>{of.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup> : null;
                  })}
                </select>
              </label>
            ) : (
              <label className="fld"><span>Propiedad</span>
                <select className="inp" name="unit" required defaultValue="">
                  <option value="" disabled>Elegí la propiedad</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                {!units.length && <small>Primero cargá una propiedad.</small>}
              </label>
            )}
            <label className="fld"><span>Como</span>
              <select className="inp" name="role" defaultValue={role ?? 'propietario'}>{ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
            </label>
            {mode === 'unit' && <>
              <label className="fld"><span>Nombre (si es nueva)</span><input className="inp" name="new_name" maxLength={120} placeholder="Nombre y apellido" /></label>
              <label className="fld"><span>WhatsApp (si es nueva)</span><input className="inp" name="new_whatsapp" inputMode="tel" maxLength={30} placeholder="261 555 1234" /></label>
            </>}
          </div>
          <label className="fld"><span>Detalle (opcional)</span><input className="inp" name="note" maxLength={120} placeholder="Copropietaria 50%, encargado del edificio, administración del consorcio…" /></label>
          <div className="row"><button className="btn btn-primary">Vincular</button></div>
        </form>
      </details>
    </section>
  );
}
