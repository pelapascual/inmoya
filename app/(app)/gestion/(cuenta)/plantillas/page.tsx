import Link from 'next/link';
import { requireGestion } from '@/lib/server/gestion';
import { templatesOf } from '@/lib/server/gestion-docs';
import { copyTemplate, deleteTemplate, saveTemplate } from '@/lib/server/actions/gestion';
import { VARS } from '@/lib/gestion-templates';

export const metadata = { title: 'Modelos de contrato' };

const OK: Record<string, [string, string]> = {
  guardada: ['okmsg', 'Guardamos el modelo. Ya lo podés usar desde cualquier contrato.'],
  borrada: ['okmsg', 'Borramos el modelo.'],
  vacia: ['err', 'El modelo no puede estar vacío.'],
};

export default async function Plantillas({ searchParams }: { searchParams: Promise<{ ok?: string; editar?: string; ver?: string; nueva?: string }> }) {
  const sp = await searchParams;
  const { biz } = await requireGestion();
  const all = templatesOf(biz.id);
  const edit = sp.nueva ? { id: '', name: '', body: '', own: true } : all.find((t) => t.own && t.id === sp.editar);
  const open = sp.ver ?? sp.editar;

  if (edit) {
    return (
      <>
        <div className="ap-head"><div><h1>{edit.id ? 'Editar modelo' : 'Modelo nuevo'}</h1><p>Escribí el texto y usá las variables: se completan solas con los datos de cada contrato.</p></div><Link href="/gestion/plantillas" className="btn btn-line">Volver</Link></div>
        <form action={saveTemplate} className="card" style={{ display: 'grid', gap: 12 }}>
          <input type="hidden" name="id" value={edit.id} />
          <label className="fld"><span>Nombre</span><input className="inp" name="name" defaultValue={edit.name} maxLength={80} placeholder="Ej.: Vivienda con garantía propietaria" required /></label>
          <label className="fld"><span>Texto del contrato</span><textarea className="inp" name="body" defaultValue={edit.body} rows={22} style={{ fontFamily: 'Georgia, serif', fontSize: 14 }} required /></label>
          <div>
            <p className="small" style={{ margin: '0 0 6px' }}>Variables que podés usar (copiá con las llaves):</p>
            <div className="gvars">{VARS.map((v) => <span key={v.k} className="small"><code>{`{{${v.k}}}`}</code> {v.label}</span>)}</div>
          </div>
          <div><button className="btn btn-primary">Guardar modelo</button></div>
        </form>
      </>
    );
  }

  return (
    <>
      <div className="ap-head">
        <div><h1>Modelos de contrato</h1><p>Generá el contrato de cada alquiler con los datos ya cargados, listo para imprimir y firmar.</p></div>
        <Link href="/gestion/plantillas?nueva=1" className="btn btn-primary">+ Modelo propio</Link>
      </div>
      {sp.ok && OK[sp.ok] && <div className={OK[sp.ok][0]} role="status">{OK[sp.ok][1]}</div>}
      <div className="err" role="note" style={{ background: 'var(--gold-bg, #fff3d6)', color: 'var(--ink)' }}>Los modelos de base son orientativos. Antes de usarlos, que los revise tu abogado o escribano y los adapte a tu caso y a la ley vigente.</div>
      <p className="small muted">Para generar un contrato, entrá a <Link href="/gestion/contratos">Contratos</Link>, abrí uno y tocá &quot;Generar contrato&quot;.</p>
      {all.map((t) => (
        <section className="card" key={t.id}>
          <div className="row sb">
            <div><h2 style={{ margin: 0 }}>{t.name}</h2><span className="small muted">{t.own ? 'Tu modelo' : 'Modelo de base de inmoya'}</span></div>
            <div className="row">
              {t.own ? (
                <>
                  <Link href={`/gestion/plantillas?editar=${t.id}`} className="btn btn-line sm">Editar</Link>
                  <form action={deleteTemplate}><input type="hidden" name="id" value={t.id} /><button className="btn btn-line sm">Borrar</button></form>
                </>
              ) : (
                <form action={copyTemplate}><input type="hidden" name="id" value={t.id} /><button className="btn btn-line sm">Copiar y editar</button></form>
              )}
            </div>
          </div>
          <details className="gmore" open={open === t.id}><summary>Ver el texto</summary><pre className="gtpl">{t.body}</pre></details>
        </section>
      ))}
    </>
  );
}
