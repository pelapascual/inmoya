import type { Metadata } from 'next';
import { db } from '@/lib/server/db';
import { ivaLabel } from '@/lib/server/payconf';
import { requireBusiness } from '@/lib/server/auth';
import { adPrices, ctr, perfByBanner, perfBySlot, type Banner } from '@/lib/server/banners';
import { datesLabel, slotsLabel, statusPill, targetLabel } from '@/lib/server/banner-view';
import { money } from '@/lib/server/billing';
import { SLOTS } from '@/lib/ad-slots';
import { BannerForm } from '@/components/app/BannerForm';

export const metadata: Metadata = { title: 'Publicitar' };

export default async function Publicitar({ searchParams }: { searchParams: Promise<{ nuevo?: string }> }) {
  const { biz } = await requireBusiness();
  const sp = await searchParams;
  const mine = db().prepare('SELECT * FROM banners WHERE business_id = ? ORDER BY created_at DESC').all(biz.id) as Banner[];
  const perf = perfByBanner();
  const bySlot = perfBySlot();
  const reach = Object.fromEntries(SLOTS.map((s) => [s.id, bySlot.get(s.id)?.views ?? 0]));
  const showForm = sp.nuevo === '1' || !mine.length;
  return (
    <>
      <div className="ap-head">
        <div><h1>Publicitar en inmoya</h1><p>Mostrá tu marca a la gente que está buscando casa, en la zona y el tipo de propiedad que te sirve.</p></div>
        {!showForm && <a className="btn btn-primary" href="/panel/publicitar?nuevo=1">+ Nueva campaña</a>}
      </div>
      {mine.length > 0 && (
        <section className="card">
          <h2>Mis campañas</h2>
          <div className="bn-list">
            {mine.map((b) => {
              const p = perf.get(b.id);
              const st = statusPill(b);
              return (
                <article key={b.id} className="bn-row">
                  <div className={`bn-thumb ${b.image || b.image_m ? 'imagen' : 'texto'}`} style={b.image || b.image_m ? undefined : { background: b.color || '#13212C' }}>
                    {b.image || b.image_m ? <img src={(b.image || b.image_m)!} alt="" /> : <span>{b.title || b.text}</span>}
                  </div>
                  <div className="bn-info">
                    <div className="row" style={{ gap: 8 }}><b>{b.title || b.name}</b><span className={`pill ${st.cls}`}>{st.label}</span></div>
                    <span className="small">{slotsLabel(b)}</span>
                    <span className="small muted">{targetLabel(b)} · {datesLabel(b)} · {money(b.price)}</span>
                  </div>
                  <div className="bn-nums"><div><b>{(p?.views ?? 0).toLocaleString('es-AR')}</b><span>vistas</span></div><div><b>{p?.clicks ?? 0}</b><span>clics</span></div><div><b>{ctr(p)}</b><span>CTR</span></div></div>
                  <div className="row bn-act">{b.status === 'pendiente' && <a className="btn sm btn-mint" href="/panel/pagos">Pagar</a>}</div>
                </article>
              );
            })}
          </div>
        </section>
      )}
      {showForm && <BannerForm mode="negocio" prices={adPrices()} reach={reach} advertiser={biz.name} iva={!!ivaLabel()} />}
    </>
  );
}
