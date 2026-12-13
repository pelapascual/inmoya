import type { Metadata } from 'next';
import { db, getSetting } from '@/lib/server/db';
import { ivaLabel } from '@/lib/server/payconf';
import { adPrices, ctr, dailyOf, occupancy, perfByBanner, perfBySlot, type Banner } from '@/lib/server/banners';
import { datesLabel, slotsLabel, statusPill, targetLabel, toFormBanner } from '@/lib/server/banner-view';
import { bannerStatus, deleteBanner, saveAdPrices } from '@/lib/server/actions/banners';
import { money } from '@/lib/server/billing';
import { SLOTS } from '@/lib/ad-slots';
import { Cols, Kpi } from '@/components/app/Charts';
import { BannerForm } from '@/components/app/BannerForm';

export const metadata: Metadata = { title: 'Banners y publicidad' };
const TABS = [['campanas', 'Campañas'], ['nuevo', 'Nuevo banner'], ['espacios', 'Espacios y precios'], ['rendimiento', 'Rendimiento']] as const;
const OK: Record<string, string> = {
  creado: 'Banner creado y al aire.', editado: 'Cambios guardados.', cobro: 'Banner creado. Le generamos el cobro al negocio: sale al aire apenas se apruebe el pago.',
  borrado: 'Banner borrado.', precios: 'Precios guardados.',
};

export default async function Banners({ searchParams }: { searchParams: Promise<{ tab?: string; edit?: string; ok?: string; f?: string }> }) {
  const sp = await searchParams;
  const edit = sp.edit ? (db().prepare('SELECT * FROM banners WHERE id = ?').get(Number(sp.edit)) as Banner | undefined) : undefined;
  const tab = edit ? 'nuevo' : TABS.some(([k]) => k === sp.tab) ? sp.tab! : 'campanas';
  const all = db().prepare("SELECT * FROM banners ORDER BY CASE status WHEN 'pendiente' THEN 0 WHEN 'activo' THEN 1 WHEN 'pausado' THEN 2 ELSE 3 END, created_at DESC").all() as Banner[];
  const perf = perfByBanner();
  const bySlot = perfBySlot();
  const occ = occupancy();
  const prices = adPrices();
  const live = all.filter((b) => b.status === 'activo');
  const tot = [...perf.values()].reduce((a, p) => ({ views: a.views + p.views, clicks: a.clicks + p.clicks }), { views: 0, clicks: 0 });
  const monthly = live.reduce((a, b) => a + b.price / Math.max(1, b.months), 0);
  const reach = Object.fromEntries(SLOTS.map((s) => [s.id, bySlot.get(s.id)?.views ?? 0]));
  const filter = sp.f;
  const shown = filter ? all.filter((b) => b.status === filter) : all;
  return (
    <>
      <div className="ap-head">
        <div><h1>Banners y publicidad</h1><p>8 espacios en el sitio, segmentados por zona, operación, tipo de propiedad, aviso puntual, dispositivo y horario.</p></div>
        <a className="btn btn-primary" href="/admin/banners?tab=nuevo">+ Nuevo banner</a>
      </div>
      {sp.ok && OK[sp.ok] && <div className="okmsg" role="status">{OK[sp.ok]}</div>}
      <div className="kpis">
        <Kpi k="Campañas al aire" n={live.length}><span className="small muted">{all.filter((b) => b.status === 'pendiente').length} esperando pago</span></Kpi>
        <Kpi k="Vistas (30 días)" n={tot.views.toLocaleString('es-AR')} />
        <Kpi k="Clics (30 días)" n={tot.clicks.toLocaleString('es-AR')}><span className="small muted">CTR {ctr(tot)}</span></Kpi>
        <Kpi k="Facturación mensual en publicidad" n={money(monthly)} />
      </div>
      <div className="row" aria-label="Secciones">
        {TABS.map(([t, l]) => <a key={t} href={`/admin/banners?tab=${t}`} className="chip" aria-pressed={tab === t} style={{ textDecoration: 'none' }}>{l}</a>)}
      </div>

      {tab === 'campanas' && (
        <section className="card">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2>Campañas</h2>
            <div className="row small">{[['', 'Todas'], ['activo', 'Al aire'], ['pendiente', 'Por cobrar'], ['pausado', 'Pausadas'], ['terminado', 'Terminadas']].map(([k, l]) => <a key={k} href={`/admin/banners${k ? '?f=' + k : ''}`} className="chip" aria-pressed={(filter ?? '') === k} style={{ textDecoration: 'none' }}>{l}</a>)}</div>
          </div>
          {!shown.length && <div className="empty"><strong>Todavía no hay banners</strong><span>Creá el primero o esperá a que un negocio contrate desde su panel.</span><a className="btn btn-primary sm" href="/admin/banners?tab=nuevo">Crear banner</a></div>}
          <div className="bn-list">
            {shown.map((b) => {
              const p = perf.get(b.id);
              const st = statusPill(b);
              return (
                <article key={b.id} className="bn-row">
                  <div className={`bn-thumb ${b.image || b.image_m ? 'imagen' : 'texto'}`} style={b.image || b.image_m ? undefined : { background: b.color || '#13212C' }}>
                    {b.image || b.image_m ? <img src={(b.image || b.image_m)!} alt="" /> : <span>{b.title || b.text}</span>}
                  </div>
                  <div className="bn-info">
                    <div className="row" style={{ gap: 8 }}><b>{b.name}</b><span className={`pill ${st.cls}`}>{st.label}</span></div>
                    <span className="small">{b.advertiser} · {slotsLabel(b)}</span>
                    <span className="small muted">{targetLabel(b)} · {datesLabel(b)} · {money(b.price)}</span>
                  </div>
                  <div className="bn-nums"><div><b>{(p?.views ?? 0).toLocaleString('es-AR')}</b><span>vistas</span></div><div><b>{p?.clicks ?? 0}</b><span>clics</span></div><div><b>{ctr(p)}</b><span>CTR</span></div></div>
                  <div className="row bn-act">
                    <a className="btn sm btn-line" href={`/admin/banners?edit=${b.id}`}>Editar</a>
                    {b.status === 'activo' && <form action={bannerStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="to" value="pausado" /><button className="btn sm btn-line">Pausar</button></form>}
                    {b.status !== 'activo' && <form action={bannerStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="to" value="activo" /><button className="btn sm btn-mint">{b.status === 'pendiente' ? 'Activar sin pago' : 'Poner al aire'}</button></form>}
                    {b.status === 'pendiente' && <form action={bannerStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="to" value="rechazado" /><button className="btn sm btn-line">Rechazar</button></form>}
                    {b.status !== 'activo' && <form action={deleteBanner}><input type="hidden" name="id" value={b.id} /><button className="btn sm btn-line">Borrar</button></form>}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'nuevo' && (
        <BannerForm mode="admin" prices={prices} reach={reach} b={edit ? toFormBanner(edit) : undefined}
          bizs={(db().prepare("SELECT id, name FROM businesses WHERE status = 'activo' ORDER BY name").all() as { id: number; name: string }[]).map((x) => ({ id: x.id, name: x.name }))} />
      )}

      {tab === 'espacios' && (
        <form action={saveAdPrices} className="card">
          <h2>Espacios, ocupación y precios</h2>
          <p className="small muted" style={{ margin: 0 }}>Precio por mes en pesos{ivaLabel() ? ' más IVA' : ''}. Los negocios ven estos precios al contratar desde su panel. 3 meses tienen 10% off y 6 o más, 20%.</p>
          <label className="row small" style={{ gap: 8 }}><input type="checkbox" name="libre" value="1" defaultChecked={getSetting<boolean>('ads_libre', true)} /> Mostrar <b>&quot;Espacio disponible&quot;</b> en los espacios que no tienen banner (lleva a contratarlo)</label>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Espacio</th><th>Medida</th><th>Ocupación</th><th>Vistas 30 días</th><th>CTR</th><th>Precio/mes</th></tr></thead>
            <tbody>{SLOTS.map((s) => {
              const n = occ.get(s.id) ?? 0;
              return (
                <tr key={s.id}>
                  <td><b>{s.name}</b><div className="small muted">{s.where}</div></td>
                  <td className="small">{s.size}</td>
                  <td><div className="bn-occ" title={`${n} de ${s.max}`}>{Array.from({ length: s.max }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</div><span className="small muted">{n >= s.max ? 'Lleno (rotan)' : `${s.max - n} lugares`}</span></td>
                  <td>{(bySlot.get(s.id)?.views ?? 0).toLocaleString('es-AR')}</td>
                  <td>{ctr(bySlot.get(s.id))}</td>
                  <td><input className="inp" name={s.id} defaultValue={prices[s.id]} inputMode="numeric" style={{ width: 120 }} /></td>
                </tr>
              );
            })}</tbody>
          </table></div>
          <button className="btn btn-primary" style={{ alignSelf: 'flex-start' }}>Guardar precios</button>
        </form>
      )}

      {tab === 'rendimiento' && (
        <>
          <section className="card">
            <h2>Clics por día (30 días)</h2>
            <Cols rows={dailyOf(null).map((r) => ({ label: r.day.slice(8), n: r.clicks }))} />
          </section>
          <section className="card">
            <h2>Por espacio</h2>
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Espacio</th><th>Vistas</th><th>Clics</th><th>CTR</th></tr></thead>
              <tbody>{SLOTS.map((s) => <tr key={s.id}><td>{s.name}</td><td>{(bySlot.get(s.id)?.views ?? 0).toLocaleString('es-AR')}</td><td>{bySlot.get(s.id)?.clicks ?? 0}</td><td>{ctr(bySlot.get(s.id))}</td></tr>)}</tbody>
            </table></div>
          </section>
        </>
      )}
    </>
  );
}
