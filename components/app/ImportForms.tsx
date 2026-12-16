'use client';
import { useActionState } from 'react';
import { importCSV, importLink, importText, saveFeed } from '@/lib/server/actions/importar';
import { IMPORT_CONSENT_TEXT } from '@/lib/importConsent';

function Msg({ s }: { s: { error?: string; ok?: string } | undefined }) {
  return <>{s?.error && <div className="err" role="alert">{s.error}</div>}{s?.ok && <div className="okmsg">{s.ok}</div>}</>;
}

/** Casilla obligatoria antes de importar: quien importa se hace cargo de las fotos y textos (marcas de agua incluidas). */
function Consent({ optional }: { optional?: boolean }) {
  return (
    <label className="imp-consent">
      <input type="checkbox" name="acepto" required={!optional} />
      <span><b>Me hago responsable de lo que importo.</b> {IMPORT_CONSENT_TEXT.replace(/^Me hago cargo de lo que importo\. /, '')}</span>
    </label>
  );
}

export function CsvForm() {
  const [s, a, p] = useActionState(importCSV, undefined);
  return (
    <form action={a} className="card">
      <h2>Desde una planilla</h2>
      <p className="small muted" style={{ margin: 0 }}>Exportá tus propiedades a Excel o Google Sheets, guardá como CSV y subilo. Reconocemos los nombres de columna más comunes (Tokko, Xintel, Kiteprop y planillas propias). <a href="/api/panel/plantilla">Bajá la plantilla de ejemplo</a>.</p>
      <label className="fld"><span>Archivo CSV</span><input className="inp" type="file" name="file" accept=".csv,text/csv,text/plain" /></label>
      <details><summary className="small" style={{ cursor: 'pointer' }}>O pegá el contenido</summary><textarea className="inp" name="text" rows={6} placeholder="codigo;operacion;tipo;zona;precio;..." /></details>
      <Consent />
      <Msg s={s} />
      <div><button className="btn btn-primary" disabled={p}>{p ? 'Leyendo y bajando fotos…' : 'Importar'}</button></div>
      <p className="tiny muted" style={{ margin: 0 }}>Entran como borrador para que las revises. Si una fila trae fotos por link, las bajamos y optimizamos.</p>
    </form>
  );
}

export function FeedForm({ url }: { url: string }) {
  const [s, a, p] = useActionState(saveFeed, undefined);
  return (
    <form action={a} className="card">
      <h2>Desde tu sistema de gestión</h2>
      <p className="small muted" style={{ margin: 0 }}>Pegá la dirección del feed XML o CSV que te da tu sistema (Tokko, Xintel, Kiteprop, 2clics u otro). Se sincroniza solo todos los días: lo nuevo entra, los cambios de precio se actualizan y lo que das de baja allá se pausa acá.</p>
      <label className="fld"><span>Dirección del feed</span><input className="inp" name="feedUrl" defaultValue={url} placeholder="https://..." /></label>
      <Consent optional />
      <p className="tiny muted" style={{ margin: 0 }}>Para desconectar el feed, borrá la dirección y guardá (no hace falta marcar la casilla).</p>
      <Msg s={s} />
      <div><button className="btn btn-primary" disabled={p}>{p ? 'Sincronizando…' : url ? 'Guardar y sincronizar' : 'Conectar'}</button></div>
    </form>
  );
}

export function LinkForm() {
  const [s, a, p] = useActionState(importLink, undefined);
  return (
    <form action={a} className="card">
      <h2>Link de tu aviso en otro portal</h2>
      <p className="small muted" style={{ margin: 0 }}>Zonaprop, Argenprop, Inmoclick, MercadoLibre o tu propia web. Leemos el aviso, armamos la ficha con sus fotos y vos la revisás.</p>
      <label className="fld"><span>Link del aviso</span><input className="inp" name="url" placeholder="https://www.zonaprop.com.ar/propiedades/..." /></label>
      <Consent />
      <Msg s={s} />
      <div><button className="btn btn-primary" disabled={p}>{p ? 'Leyendo el aviso…' : 'Traer aviso'}</button></div>
      <p className="tiny muted" style={{ margin: 0 }}>De a un aviso y siempre a pedido tuyo. No leemos portales en forma masiva.</p>
    </form>
  );
}

export function TextForm() {
  const [s, a, p] = useActionState(importText, undefined);
  return (
    <form action={a} className="card">
      <h2>Pegar texto (Facebook Marketplace u otro lado)</h2>
      <p className="small muted" style={{ margin: 0 }}>Facebook no deja traer avisos solos. Pegá el texto del aviso y completamos la ficha: operación, tipo, dormitorios, m², precio, zona y comodidades. Las fotos las sumás después.</p>
      <textarea className="inp" name="text" rows={6} placeholder="Alquilo depto 2 dorm en Dorrego, Guaymallén. Cochera, patio, acepto mascotas. $580.000 + expensas 45 mil..." />
      <Consent />
      <Msg s={s} />
      <div><button className="btn btn-primary" disabled={p}>{p ? 'Leyendo…' : 'Completar ficha'}</button></div>
    </form>
  );
}
