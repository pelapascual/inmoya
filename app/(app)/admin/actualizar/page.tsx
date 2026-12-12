import type { Metadata } from 'next';
import { actualizador, releases, tagNum, REPO } from '@/lib/server/updater';
import { instalarVersion, reiniciarSitio, volverVersionAnterior } from '@/lib/server/actions/actualizar';
import { AutoRefresh } from './AutoRefresh';
import { SubirZip } from './SubirZip';

export const metadata: Metadata = { title: 'Actualizar sitio' };
export const dynamic = 'force-dynamic';

const OK: Record<string, [string, string]> = {
  instalando: ['okmsg', 'Bajando e instalando la versión. Tarda uno o dos minutos; el sitio se reinicia solo y esta página se actualiza sola.'],
  volviendo: ['okmsg', 'Volviendo a la versión anterior. En unos segundos el sitio se reinicia solo.'],
  reiniciando: ['okmsg', 'Reiniciando el sitio…'],
  'sin-hosting': ['err', 'Esto solo funciona con el sitio instalado en el hosting (no en la vista de prueba).'],
  'no-encontrada': ['err', 'No encontré esa versión en GitHub. Probá de nuevo en un rato.'],
  'error-atras': ['err', 'No hay una versión anterior guardada todavía.'],
};

const fecha = (s?: string | number) => (s ? new Date(s).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }) : '');

export default async function Actualizar({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const sp = await searchParams;
  const a = actualizador();
  const info = a?.info();
  const { list, error } = await releases();
  const actual = info?.actual;
  const nActual = tagNum(actual?.tag);
  const ultima = list[0];
  const hayNueva = !!ultima && tagNum(ultima.tag) > nActual;
  const enCurso = info?.ocupado || ['bajando', 'instalando'].includes(info?.estado?.estado || '') && Date.now() - (info?.estado?.fecha || 0) < 5 * 60e3;
  const msg = sp.ok ? OK[sp.ok] : null;

  return (
    <>
      <div className="ap-head">
        <div><h1>Actualizar sitio</h1><p>Instalá la última versión con un botón, sin subir zips. Tus datos, fotos y cuentas no se tocan.</p></div>
      </div>
      {msg && <div className={msg[0]} role="status">{msg[1]}</div>}
      {(enCurso || sp.ok === 'instalando' || sp.ok === 'volviendo' || sp.ok === 'reiniciando') && <AutoRefresh />}

      <div className="card upd-now">
        <div>
          <span className="muted">Versión instalada</span>
          <b className="upd-tag">{actual?.tag && actual.tag !== 'local' ? actual.tag : a ? 'Sin número (instalada a mano)' : 'Vista de prueba'}</b>
          {actual?.fecha && <span className="muted">Armada el {fecha(actual.fecha)}</span>}
        </div>
        {info?.estado && (info.estado.estado !== 'listo' || Date.now() - info.estado.fecha < 3 * 60e3) && (
          <div className={'upd-state ' + info.estado.estado}>
            {info.estado.estado === 'bajando' && 'Bajando la versión…'}
            {info.estado.estado === 'instalando' && 'Instalando…'}
            {info.estado.estado === 'listo' && (info.estado.mensaje || 'Listo')}
            {info.estado.estado === 'error' && 'No se pudo: ' + (info.estado.mensaje || '')}
            <span className="muted"> · {fecha(info.estado.fecha)}</span>
          </div>
        )}
        {hayNueva ? (
          <form action={instalarVersion}>
            <input type="hidden" name="tag" value={ultima.tag} />
            <button className="btn btn-mint" disabled={!a || enCurso}>Actualizar a {ultima.tag}</button>
          </form>
        ) : ultima ? (
          <span className="badge ok">Estás al día</span>
        ) : null}
      </div>

      {error && <div className="err">{error}</div>}

      <h2 className="ap-h2">Versiones</h2>
      <p className="muted">Cada vez que se suben cambios al sitio, GitHub arma una versión nueva sola. Podés instalar cualquiera.</p>
      <div className="card upd-list">
        {list.length === 0 && !error && <p className="muted">Todavía no hay versiones publicadas.</p>}
        {list.map((r) => {
          const es = r.tag === actual?.tag;
          return (
            <div key={r.tag} className="upd-row">
              <div>
                <b>{r.tag}</b> {es && <span className="badge ok">Instalada</span>}
                <div>{r.titulo}</div>
                <span className="muted">{fecha(r.fecha)}</span>
              </div>
              {!es && r.url && (
                <form action={instalarVersion}>
                  <input type="hidden" name="tag" value={r.tag} />
                  <button className="btn btn-line" disabled={!a || enCurso}>{tagNum(r.tag) > nActual ? 'Instalar' : 'Instalar esta'}</button>
                </form>
              )}
            </div>
          );
        })}
      </div>

      <h2 className="ap-h2">O subí un zip a mano</h2>
      <SubirZip disabled={!a?.instalarZip || !!enCurso} />
      {a && !a.instalarZip && <p className="muted">Para habilitar esto, actualizá una vez con el botón de arriba.</p>}

      <h2 className="ap-h2">Si algo salió mal</h2>
      <div className="card upd-tools">
        <form action={volverVersionAnterior}>
          <button className="btn btn-dark" disabled={!a || !info?.anterior || enCurso}>Volver a la versión anterior{info?.anterior?.tag && info.anterior.tag !== 'local' ? ` (${info.anterior.tag})` : ''}</button>
        </form>
        <form action={reiniciarSitio}>
          <button className="btn btn-line" disabled={!a || enCurso}>Reiniciar el sitio</button>
        </form>
        <p className="muted">Siempre queda guardada la versión anterior. Las versiones salen de github.com/{REPO}.</p>
      </div>
    </>
  );
}
