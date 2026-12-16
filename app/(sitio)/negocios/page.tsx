import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import { db } from '@/lib/server/db';
import { parseJSON } from '@/lib/server/listings';
import { geoNow } from '@/lib/server/geo-state';
import { liveRegions } from '@/lib/geo';
import { ZONES, zoneName } from '@/lib/data';
import type { ZoneId } from '@/lib/types';

// Guía pública de negocios: inmobiliarias, comercios y servicios, por categoría y por zona.
// Los dueños directos y los que usan solo Gestión no van: no son negocios para mostrar al público.
const CATS = [
  { id: 'inmobiliaria', label: 'Inmobiliarias', plural: 'Inmobiliarias y corredores', hint: 'Venden y alquilan propiedades.' },
  { id: 'comercio', label: 'Comercios', plural: 'Comercios', hint: 'Muebles, materiales, deco, electro.' },
  { id: 'servicios', label: 'Servicios', plural: 'Prestadores de servicios', hint: 'Mudanzas, escribanía, arquitectura, mantenimiento.' },
] as const;
type Cat = (typeof CATS)[number]['id'];
type Biz = { id: number; name: string; slug: string; kind: Cat; about: string | null; zones: string; lz: string | null; verified: number; props: number };
type SP = { cat?: string; zona?: string };

const zonaName = (z: string) => { try { return zoneName(z as ZoneId); } catch { return ''; } };

export async function generateMetadata({ searchParams }: { searchParams: Promise<SP> }): Promise<Metadata> {
  const sp = await searchParams;
  const cat = CATS.find((c) => c.id === sp.cat);
  const zona = ZONES.find((z) => z.id === sp.zona);
  const what = cat ? cat.plural : 'Inmobiliarias, comercios y servicios';
  return {
    title: `${what}${zona ? ` en ${zona.name}` : ''}: guía de negocios`,
    description: `${what}${zona ? ` que trabajan en ${zona.name}` : ''}. Encontrá con quién comprar, alquilar, mudarte, amueblar o arreglar tu casa.`,
    alternates: { canonical: '/negocios' + (cat || zona ? '?' + new URLSearchParams({ ...(cat ? { cat: cat.id } : {}), ...(zona ? { zona: zona.id } : {}) }) : '') },
  };
}

export default async function Negocios({ searchParams }: { searchParams: Promise<SP> }) {
  await connection();
  const sp = await searchParams;
  const gv = geoNow();
  const regs = gv.regions.map((g) => liveRegions().find((r) => r.region.slug === g.slug) ?? null).filter((r) => r !== null);
  const zonasOn = ZONES.filter((z) => regs.some((r) => r.region.slug === z.region) && !gv.offZones.includes(z.id));
  const cat = CATS.find((c) => c.id === sp.cat)?.id ?? '';
  const zona = zonasOn.find((z) => z.id === sp.zona)?.id ?? '';

  // Verificados primero, después los que más publican, después por nombre.
  const all = db().prepare(
    `SELECT b.id, b.name, b.slug, b.kind, b.about, b.zones, b.verified,
       (SELECT GROUP_CONCAT(DISTINCT zona) FROM listings WHERE business_id = b.id AND status IN ('activa','reservada')) lz,
       (SELECT COUNT(*) FROM listings WHERE business_id = b.id AND status IN ('activa','reservada')) props
     FROM businesses b WHERE b.status = 'activo' AND b.kind IN ('inmobiliaria','comercio','servicios')
     ORDER BY b.verified DESC, props DESC, b.name COLLATE NOCASE`,
  ).all() as unknown as Biz[];
  const zonesOf = (b: Biz) => [...new Set([...parseJSON<string[]>(b.zones ?? '', []), ...(b.lz ?? '').split(',').filter(Boolean)])].filter((z) => zonasOn.some((x) => x.id === z));
  const inZona = zona ? all.filter((b) => zonesOf(b).includes(zona)) : all;
  const list = cat ? inZona.filter((b) => b.kind === cat) : inZona;
  const count = (k: string) => inZona.filter((b) => b.kind === k).length;
  const zcount = (z: string) => (cat ? all.filter((b) => b.kind === cat) : all).filter((b) => zonesOf(b).includes(z)).length;

  const href = (patch: SP) => {
    const v = { cat, zona, ...patch };
    const u = new URLSearchParams(Object.entries(v).filter(([, x]) => x) as [string, string][]);
    return '/negocios' + (u.toString() ? '?' + u : '');
  };
  const zName = zona ? zonaName(zona) : '';
  const groups = (cat ? CATS.filter((c) => c.id === cat) : CATS).map((c) => ({ ...c, rows: list.filter((b) => b.kind === c.id) })).filter((g) => g.rows.length);

  return (
    <main className="wrap guia">
      <h1 className="display" style={{ margin: '8px 0 4px' }}>Guía de negocios{zName ? ` en ${zName}` : ''}</h1>
      <p className="lead" style={{ marginTop: 0 }}>Inmobiliarias, comercios y servicios para comprar, alquilar, mudarte, amueblar o arreglar tu casa.</p>

      <nav className="chips" aria-label="Categoría" style={{ margin: '16px 0 10px' }}>
        <Link href={href({ cat: '' })} className="chip" aria-current={!cat ? 'page' : undefined}>Todos <span className="muted">{inZona.length}</span></Link>
        {CATS.map((c) => <Link key={c.id} href={href({ cat: c.id })} className="chip" aria-current={cat === c.id ? 'page' : undefined}>{c.label} <span className="muted">{count(c.id)}</span></Link>)}
      </nav>
      <nav className="chips neg-zonas" aria-label="Zona" style={{ marginBottom: 20 }}>
        <Link href={href({ zona: '' })} className="chip sq" aria-current={!zona ? 'page' : undefined}>Todas las zonas</Link>
        {zonasOn.map((z) => {
          const n = zcount(z.id);
          if (!n && zona !== z.id) return null;
          return <Link key={z.id} href={href({ zona: z.id })} className="chip sq" aria-current={zona === z.id ? 'page' : undefined}>{z.name}{regs.length > 1 ? <span className="tiny muted"> · {regs.find((r) => r.region.slug === z.region)?.region.name}</span> : null} <span className="muted">{n}</span></Link>;
        })}
      </nav>

      {!groups.length ? (
        <div className="card" style={{ padding: 24 }}>
          <strong>Todavía no hay {cat ? CATS.find((c) => c.id === cat)!.label.toLowerCase() : 'negocios'}{zName ? ` en ${zName}` : ''}.</strong>
          <p className="small" style={{ margin: '6px 0 0' }}>{zona || cat ? <Link href="/negocios">Ver todos los negocios</Link> : null}</p>
        </div>
      ) : groups.map((g) => (
        <section key={g.id} className="section" aria-label={g.plural}>
          <div className="section-head"><div>
            <h2 className="h2">{g.plural}{zName ? ` en ${zName}` : ''} <span className="small muted">· {g.rows.length}</span></h2>
            <p className="small" style={{ margin: '4px 0 0' }}>{g.hint}</p>
          </div></div>
          <div className="grid-cards">
            {g.rows.map((b) => {
              const zs = zonesOf(b);
              return (
                <Link key={b.id} href={`/inmobiliaria/${b.slug}`} className="pcard biz-card" data-track="guia_negocio" data-label={b.name}>
                  <div className="pbody">
                    <span className="biz-av" aria-hidden="true">{b.name.trim().slice(0, 1).toUpperCase()}</span>
                    <strong style={{ fontSize: 17 }}>{b.name}</strong>
                    <span className="small">{b.verified ? '✓ Verificado' : ''}{b.verified && b.props ? ' · ' : ''}{b.props ? `${b.props} ${b.props === 1 ? 'propiedad' : 'propiedades'}` : ''}</span>
                    {zs.length > 0 && <span className="tiny muted">{zs.map(zonaName).join(' · ')}</span>}
                    {b.about && <span className="small" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{b.about}</span>}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <section className="section">
        <Link href="/sumate" className="pcard biz-card biz-join" data-track="guia_sumate" style={{ display: 'block', maxWidth: 520 }}>
          <div className="pbody">
            <span className="biz-av" aria-hidden="true">+</span>
            <strong style={{ fontSize: 17 }}>¿Tenés una inmobiliaria, un comercio o un servicio?</strong>
            <span className="small">Sumalo en un minuto y aparecé en esta guía, en tu categoría y en las zonas donde trabajás.</span>
          </div>
        </Link>
      </section>
    </main>
  );
}
