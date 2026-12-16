import { db } from '@/lib/server/db';
import { saveGeo, updateRegion } from '@/lib/server/actions/admin';
import { geoMap } from '@/lib/server/geo-state';
import { GEO_LABEL, barrioState, regionState, zoneState, type GeoState } from '@/lib/geo-state';
import { COUNTRIES } from '@/lib/geo';
import { ZONES } from '@/lib/data';
import { AddRegionForm } from '@/components/app/AdminForms';

type R = { id: number; parent_id: number | null; level: string; slug: string; name: string; status: string; currency: string | null; manager: string | null; sort: number };
const LV: Record<string, string> = { country: 'País', province: 'Provincia', region: 'Región' };
const PILL: Record<string, string> = { activa: 'pill', beta: 'pill w', pronto: 'pill n', pausada: 'pill b' };

const GPILL: Record<GeoState, string> = { activa: 'pill', pronto: 'pill n', apagada: 'pill b' };
function GeoSel({ name, v, small }: { name: string; v: GeoState; small?: boolean }) {
  return (
    <select name={'g_' + name} defaultValue={v} className="inp geo-sel" data-v={v} style={small ? { fontSize: 12 } : undefined} aria-label="Estado">
      {(['activa', 'pronto', 'apagada'] as GeoState[]).map((s) => <option key={s} value={s}>{GEO_LABEL[s]}</option>)}
    </select>
  );
}

export default async function Regiones({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  const gm = geoMap();
  const all = db().prepare('SELECT * FROM regions ORDER BY sort, name').all() as unknown as R[];
  const bizBy = new Map((db().prepare('SELECT region, COUNT(*) n FROM businesses GROUP BY region').all() as { region: string; n: number }[]).map((r) => [r.region, r.n]));
  const tree: { r: R; depth: number }[] = [];
  const walk = (pid: number | null, depth: number) => all.filter((r) => r.parent_id === pid).forEach((r) => (tree.push({ r, depth }), walk(r.id, depth + 1)));
  walk(null, 0);
  const label = (r: R) => {
    const p = all.find((x) => x.id === r.parent_id);
    return p ? `${r.name}, ${p.name}` : r.name;
  };
  return (
    <>
      <div className="ap-head"><div><h1>Países, provincias y zonas</h1><p>Se abre lugar por lugar: <b>activa</b> se ve en el sitio, <b>beta</b> acepta negocios, <b>pronto</b> muestra “muy pronto”, <b>pausada</b> se oculta.</p></div></div>
      {ok === 'geo' && <div className="okmsg" role="status">Listo, ya se ve así en el sitio.</div>}
      <section className="card geo-card" id="que-se-ve">
        <h2 className="h3" style={{ marginTop: 0 }}>Qué se ve en el sitio</h2>
        <p className="small muted" style={{ marginTop: 0 }}>
          <b>Activa</b>: se ve en todo. <b>Próximamente</b>: la región muestra “muy pronto” y sus zonas no aparecen; una zona o barrio en Próximamente se esconde hasta que lo prendas.
          {' '}<b>Apagada</b>: no aparece en el menú, el mapa, el buscador, la Home ni Google, y nadie puede cargar ahí. Las propiedades que ya estaban quedan guardadas y vuelven solas cuando la prendés.
        </p>
        <form action={saveGeo}>
          {COUNTRIES.map((c) => (
            <div key={c.code} className="geo-country">
              <strong className="display">{c.name}</strong>
              {c.provinces.map((p) => p.regions.map((r) => {
                const rs = regionState(gm, r.slug);
                const zs = ZONES.filter((z) => z.region === r.slug);
                return (
                  <div key={r.slug} className="geo-region" data-v={rs}>
                    <div className="geo-row">
                      <span><b>{r.name}</b> <span className="tiny muted">{p.name}</span></span>
                      <span className={GPILL[rs]}>{GEO_LABEL[rs]}</span>
                      <GeoSel name={'r:' + r.slug} v={rs} />
                    </div>
                    {zs.length > 0 && (
                      <div className="geo-zones">
                        {zs.map((z) => {
                          const st = zoneState(gm, z.id);
                          const off = z.barrios.filter((b) => barrioState(gm, z.id, b) !== 'activa').length;
                          return (
                            <div key={z.id} className="geo-zone">
                              <div className="geo-row">
                                <span>{z.name}</span>
                                <span className={GPILL[st]}>{GEO_LABEL[st]}</span>
                                <GeoSel name={'z:' + z.id} v={st} />
                              </div>
                              <details open={off > 0}>
                                <summary className="tiny muted">{z.barrios.length} barrios{off ? ` · ${off} apagados o en Próximamente` : ''}</summary>
                                <div className="geo-barrios">
                                  {z.barrios.map((b) => (
                                    <label key={b} className="geo-row sm"><span>{b}</span><GeoSel name={`b:${z.id}|${b}`} v={barrioState(gm, z.id, b)} small /></label>
                                  ))}
                                </div>
                              </details>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {zs.length === 0 && <p className="tiny muted" style={{ margin: '2px 0 0 12px' }}>Todavía sin zonas dibujadas en el mapa.</p>}
                  </div>
                );
              }))}
            </div>
          ))}
          <div className="row" style={{ marginTop: 12 }}><button className="btn btn-primary">Guardar qué se ve</button></div>
        </form>
      </section>
      <h2 className="h3">Responsables y negocios</h2>
      <section className="card">
        <div className="tbl-wrap"><table className="tbl tree">
          <thead><tr><th>Lugar</th><th>Estado</th><th>Negocios</th><th>Responsable</th><th></th></tr></thead>
          <tbody>
            {tree.map(({ r, depth }) => (
              <tr key={r.id}>
                <td className={'lvl' + depth}>{depth ? <span className="muted">└ </span> : null}<b>{r.name}</b><div className="tiny muted">{LV[r.level]}{r.currency ? ' · ' + r.currency : ''}</div></td>
                <td><span className={PILL[r.status] ?? 'pill n'}>{r.status}</span></td>
                <td>{r.level === 'region' ? bizBy.get(r.slug) ?? 0 : ''}</td>
                <td colSpan={2}>
                  <form action={updateRegion} className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                    <input type="hidden" name="id" value={r.id} />
                    <input className="inp" name="manager" defaultValue={r.manager ?? ''} placeholder="Sin asignar" style={{ minHeight: 34, fontSize: 13, maxWidth: 160 }} aria-label="Responsable" />
                    <select name="status" defaultValue={r.status} className="inp" style={{ minHeight: 34, padding: '2px 8px', fontSize: 13, width: 'auto' }} aria-label="Estado">
                      {['activa', 'beta', 'pronto', 'pausada'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <button className="btn sm btn-line" style={{ minHeight: 34 }}>Guardar</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
      <AddRegionForm parents={all.filter((r) => r.level !== 'region').map((r) => ({ id: r.id, label: label(r) }))} />
      <p className="small muted">Cada región nueva necesita sus zonas dibujadas en el mapa ilustrado: eso lo sumo yo cuando la activen.</p>
    </>
  );
}
