import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { OpinionCard, StarsLine } from '@/components/opiniones/OpinionCard';
import { OpinionForm } from '@/components/opiniones/OpinionForm';
import { DID } from '@/lib/opiniones';
import { siteReviews, siteReviewStats } from '@/lib/server/opiniones';
import { currentUser } from '@/lib/server/auth';

export const metadata: Metadata = {
  title: 'Opiniones de inmoya',
  description: 'Qué dicen de inmoya las personas que compraron, vendieron, alquilaron o publicaron con nosotros. Dejá la tuya.',
  alternates: { canonical: '/opiniones' },
};

export default async function Opiniones({ searchParams }: { searchParams: Promise<{ hizo?: string }> }) {
  await connection();
  const { hizo } = await searchParams;
  const did = DID.some((d) => d.id === hizo) ? hizo : undefined;
  const stats = siteReviewStats();
  const list = siteReviews({ did });
  const u = await currentUser();
  const fmt = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <main className="wrap op-page">
      <p className="eyebrow">Opiniones</p>
      <h1 className="display" style={{ fontSize: 'clamp(30px,5vw,46px)' }}>Qué dicen de inmoya</h1>
      <p className="lead">Las escriben personas que compraron, vendieron, alquilaron, se alojaron o publicaron con nosotros. Publicamos las buenas y las malas.</p>

      {stats.n > 0 && (
        <section className="op-box op-sum" aria-label="Resumen">
          <div className="op-avg">
            <b>{fmt(stats.avg)}</b>
            <StarsLine n={stats.avg} size={20} />
            <span className="small muted">{stats.n} {stats.n === 1 ? 'opinión' : 'opiniones'}</span>
          </div>
          <div className="op-bars">
            {[5, 4, 3, 2, 1].map((s) => {
              const n = stats.byStars.find((x) => x.stars === s)?.n ?? 0;
              return (
                <div key={s} className="op-bar"><span className="small">{s} ★</span><i><em style={{ width: `${(n / stats.n) * 100}%` }} /></i><span className="tiny muted">{n}</span></div>
              );
            })}
          </div>
        </section>
      )}

      {stats.n > 0 && (
        <nav className="chips" aria-label="Filtrar por qué hicieron" style={{ margin: '18px 0 12px' }}>
          <Link href="/opiniones" className="chip" aria-pressed={!did} scroll={false}>Todas ({stats.n})</Link>
          {DID.filter((d) => stats.byDid.some((x) => x.did === d.id)).map((d) => (
            <Link key={d.id} href={`/opiniones?hizo=${d.id}`} className="chip" aria-pressed={did === d.id} scroll={false}>
              <span aria-hidden="true">{d.icon}</span> {d.label} ({stats.byDid.find((x) => x.did === d.id)!.n})
            </Link>
          ))}
        </nav>
      )}

      {list.length > 0 ? (
        <div className="op-grid">{list.map((r) => <OpinionCard key={r.id} r={r} />)}</div>
      ) : (
        <div className="op-empty" role="note">
          {did ? 'Todavía no hay opiniones de este tipo.' : <><b>Todavía no hay opiniones publicadas.</b> Si usaste inmoya para comprar, vender, alquilar o publicar, contanos cómo te fue y sé la primera persona en opinar.</>}
        </div>
      )}

      <section className="op-box op-leave" id="dejar">
        <h2 style={{ marginTop: 0 }}>Dejá tu opinión</h2>
        <OpinionForm name={u?.name ?? ''} hasAccount={!!u} did={did} />
      </section>
    </main>
  );
}
