import type { Metadata } from 'next';
import Link from 'next/link';
import { db, now } from '@/lib/server/db';
import { backfill, roleName, segmentOf, STAGES, upcomingBirthdays, type Contact, type Segment } from '@/lib/server/crm';
import { G_ROLES, gestionCounts, gestionPeople, type GRow } from '@/lib/server/crm-gestion';
import { createContact } from '@/lib/server/actions/crm';
import { waNumber } from '@/lib/server/billing';
import { Kpi } from '@/components/app/Charts';

export const metadata: Metadata = { title: 'CRM' };

const SRC: Record<string, string> = {
  consulta: 'Consulta', alerta: 'Alerta', favorito: 'Favoritos', alta: 'Alta de negocio', 'alta-gestion': 'Alta en Gestión',
  registro: 'Se registró', franquicia: 'Franquicias', manual: 'Cargado a mano',
};
const BIZ_KIND: Record<string, string> = { inmobiliaria: 'Inmobiliaria', comercio: 'Comercio', servicios: 'Servicios', particular: 'Dueño directo', gestion: 'Inmobiliaria' };
/** Cada tipo con su color, para que se distingan de un vistazo. */
const TYPE_PILL: Record<string, string> = { negocio: '', busca: 'b', registrado: 'n', inquilino: 'i', propietario: 'm', garante: 'w' };

type Filter = '' | Segment | 'inquilino' | 'propietario' | 'garante';
const FILTERS: [Filter, string][] = [
  ['', 'Todos'], ['negocio', 'Negocios'], ['busca', 'Buscan propiedad'], ['registrado', 'Registrados'],
  ['inquilino', 'Inquilinos'], ['propietario', 'Propietarios'], ['garante', 'Garantes'],
];

type Row = {
  key: string; href: string; name: string; sub: string; type: string; typeLabel: string; extra?: string;
  status: React.ReactNode; from: string; last: number; wa: string | null; email: string | null; tags: string[];
};

export default async function Crm({ searchParams }: { searchParams: Promise<{ q?: string; k?: string; s?: string; t?: string; nuevo?: string }> }) {
  backfill();
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const kind = (FILTERS.some(([v]) => v === sp.k) ? sp.k : sp.k === 'cliente' ? 'busca' : '') as Filter;
  const stage = STAGES.some(([k]) => k === sp.s) ? sp.s! : '';
  const tag = (sp.t ?? '').trim().toLowerCase();
  const isG = kind === 'inquilino' || kind === 'propietario' || kind === 'garante';
  // Etapa y etiquetas son del seguimiento comercial de inmoya: no aplican a la gente de Gestión.
  const withG = (kind === '' || isG) && !stage && !tag;

  const contacts = isG ? [] : (db().prepare(
    `SELECT * FROM contacts WHERE (? = '' OR kind = ?) AND (? = '' OR stage = ?) AND (? = '' OR tags LIKE ?)
       AND (? = '' OR name LIKE ? OR email LIKE ? OR whatsapp LIKE ?
         OR EXISTS (SELECT 1 FROM contact_people p WHERE p.contact_id = contacts.id AND (p.name LIKE ? OR p.email LIKE ? OR p.whatsapp LIKE ?))) ORDER BY last_at DESC LIMIT 1000`,
  ).all(...(kind === 'negocio' ? ['negocio', 'negocio'] : kind ? ['cliente', 'cliente'] : ['', '']), stage, stage, tag, `%"${tag}"%`, q, ...Array(6).fill(`%${q}%`)) as unknown as Contact[])
    .filter((c) => !kind || segmentOf(c) === kind);
  const gpeople = withG ? gestionPeople({ q, role: isG ? kind : '' }) : [];
  const bizInfo = new Map((db().prepare('SELECT id, kind, gestion_status FROM businesses').all() as { id: number; kind: string; gestion_status: string | null }[]).map((b) => [b.id, b]));

  const rows: Row[] = [
    ...contacts.map((c): Row => {
      const seg = segmentOf(c);
      const b = c.business_id ? bizInfo.get(c.business_id) : undefined;
      const st = STAGES.find(([k]) => k === c.stage)?.[1];
      return {
        key: 'c' + c.id, href: `/admin/crm/${c.id}`, name: c.name || c.email || c.whatsapp || '—', sub: [c.whatsapp, c.email].filter(Boolean).join(' · '),
        type: seg, typeLabel: seg === 'negocio' ? (b ? BIZ_KIND[b.kind] ?? 'Negocio' : 'Negocio') : seg === 'busca' ? 'Busca propiedad' : 'Registrado',
        extra: b?.gestion_status ? `Gestión: ${b.gestion_status === 'prueba' ? 'prueba' : b.gestion_status === 'activa' ? 'activa' : b.gestion_status}` : undefined,
        status: <span className={`pill ${c.stage === 'nuevo' ? 'b' : c.stage === 'perdido' ? 'n' : ''}`}>{st}</span>,
        from: (JSON.parse(c.sources) as string[]).map((s) => SRC[s] ?? s).join(', ') + (c.city ? ` · ${c.city}` : ''),
        last: c.last_at, wa: c.whatsapp, email: c.email, tags: JSON.parse(c.tags),
      };
    }),
    ...gpeople.map((p: GRow): Row => ({
      key: 'g' + p.id, href: `/admin/crm/gestion/${p.id}`, name: p.name, sub: [p.whatsapp, p.email].filter(Boolean).join(' · ') || (p.doc ? `DNI ${p.doc}` : ''),
      type: p.role, typeLabel: G_ROLES.find(([k]) => k === p.role)?.[1] ?? p.role,
      status: gStatus(p), from: `Cartera de ${p.biz}`, last: p.last_at, wa: p.whatsapp, email: p.email, tags: [],
    })),
  ].sort((a, b) => b.last - a.last);

  const k = db().prepare(
    `SELECT COUNT(*) all_, COUNT(CASE WHEN kind = 'negocio' THEN 1 END) neg, COUNT(CASE WHEN first_at > ? THEN 1 END) week,
            COUNT(CASE WHEN stage = 'nuevo' AND kind = 'cliente' THEN 1 END) fresh FROM contacts`,
  ).get(now() - 7 * 864e5) as { all_: number; neg: number; week: number; fresh: number };
  const segs = { busca: 0, registrado: 0 };
  for (const c of db().prepare("SELECT kind, sources FROM contacts WHERE kind = 'cliente'").all() as Pick<Contact, 'kind' | 'sources'>[]) {
    const s = segmentOf(c);
    if (s !== 'negocio') segs[s]++;
  }
  const g = gestionCounts();
  const link = (o: Record<string, string>) => '/admin/crm?' + new URLSearchParams(Object.entries({ q, k: kind, s: stage, t: tag, ...o }).filter(([, v]) => v)).toString();
  const bdays = upcomingBirthdays(30);
  const d = (ms: number) => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  return (
    <>
      <div className="ap-head">
        <div><h1>CRM</h1><p>Todas las personas y negocios de inmoya en un solo lugar: negocios, gente que busca, registrados y la gente de Gestión (inquilinos, propietarios y garantes).</p></div>
        <form className="row"><input className="inp" name="q" defaultValue={q} placeholder="Nombre, WhatsApp, email o DNI" style={{ width: 260 }} />{kind && <input type="hidden" name="k" value={kind} />}<button className="btn btn-line">Buscar</button></form>
      </div>
      <div className="kpis">
        <Kpi k="Negocios" n={k.neg}><span className="small muted">inmobiliarias, comercios y servicios</span></Kpi>
        <Kpi k="Buscan propiedad" n={segs.busca}><span className="small muted">{k.fresh} sin contactar</span></Kpi>
        <Kpi k="Registrados" n={segs.registrado}><span className="small muted">entraron con su cuenta</span></Kpi>
        <Kpi k="Inquilinos" n={g.inquilino}><span className="small muted">de {g.bizs} {g.bizs === 1 ? 'cuenta' : 'cuentas'} de Gestión</span></Kpi>
        <Kpi k="Propietarios y garantes" n={g.propietario + g.garante}><span className="small muted">{g.propietario} propietarios · {g.garante} garantes</span></Kpi>
      </div>
      <div className="row">
        {FILTERS.map(([v, l]) => <Link key={v} href={link({ k: v })} className="chip" aria-pressed={kind === v} style={{ textDecoration: 'none' }}>{v && <span className={`crm-dot ${TYPE_PILL[v]}`} aria-hidden />}{l}</Link>)}
      </div>
      {!isG && (
        <div className="row">
          <span className="small muted">Etapa:</span>
          {[['', 'Todas'], ...STAGES].map(([v, l]) => <Link key={v} href={link({ s: v })} className="chip" aria-pressed={stage === v} style={{ textDecoration: 'none' }}>{l}</Link>)}
          {tag && <Link href={link({ t: '' })} className="chip" aria-pressed>#{tag} ×</Link>}
          {(stage || tag) && kind === '' && <span className="tiny muted">Con etapa o etiqueta no se muestra la gente de Gestión.</span>}
        </div>
      )}
      {(isG || (withG && gpeople.length > 0)) && (
        <p className="crm-priv small" role="note">
          🔒 <b>Inquilinos, propietarios y garantes son datos de la cartera de cada inmobiliaria</b> en inmoya Gestión. Los ves para darles soporte. No los uses para ofrecerles cosas de inmoya ni los sumes a mails o avisos, salvo que la persona lo haya aceptado (Ley 25.326).
        </p>
      )}
      <section className="card">
        {!rows.length ? <div className="empty"><strong>No hay contactos con ese filtro</strong></div> : (
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Contacto</th><th>Tipo</th><th>{isG ? 'Situación' : 'Etapa / situación'}</th><th>Vino por</th><th>Última actividad</th><th><span className="sr-only">Escribir</span></th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const wa = waNumber(r.wa);
                return (
                  <tr key={r.key}>
                    <td><Link href={r.href}><b>{r.name}</b></Link><div className="small muted">{r.sub}</div>
                      {r.tags.length > 0 && <div className="row" style={{ gap: 4 }}>{r.tags.map((t) => <Link key={t} href={link({ t })} className="pill n" style={{ textDecoration: 'none' }}>#{t}</Link>)}</div>}</td>
                    <td><span className={`pill ${TYPE_PILL[r.type] ?? ''}`}>{r.typeLabel}</span>{r.extra && <div className="tiny muted" style={{ marginTop: 4 }}>{r.extra}</div>}</td>
                    <td>{r.status}</td>
                    <td className="small">{r.from}</td>
                    <td className="small">{d(r.last)}</td>
                    <td><div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      {wa && <a className="btn btn-mint sm" href={`https://wa.me/${wa}`} target="_blank" rel="noopener" aria-label={`WhatsApp a ${r.name}`}>WA</a>}
                      {r.email && <a className="btn btn-line sm" href={`mailto:${r.email}`} aria-label={`Mail a ${r.name}`}>Mail</a>}
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        )}
        {rows.length >= 500 && <p className="tiny muted">Se muestran los más recientes. Usá la búsqueda para encontrar a alguien en particular.</p>}
      </section>
      {bdays.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>🎂 Cumpleaños de los próximos 30 días</h2>
          <div className="crm-bday">
            {bdays.slice(0, 20).map((p) => (
              <Link key={p.id} href={`/admin/crm/${p.contact_id}`}>
                <b>{p.name}</b><span className="muted">{roleName(p.role)}{p.c_name ? ` de ${p.c_name}` : ''}</span>
                <span className="pill">{p.days === 0 ? 'hoy' : p.days === 1 ? 'mañana' : `en ${p.days} días`}</span>
                {!p.greet && <span className="tiny muted">sin permiso</span>}
              </Link>
            ))}
          </div>
          <p className="tiny muted" style={{ margin: '8px 0 0' }}>Saludá solo a quien aceptó (Ley 25.326). Más adelante el saludo puede salir solo por WhatsApp o mail.</p>
        </section>
      )}
      <details className="card" open={!!sp.nuevo}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>+ Cargar contacto a mano</summary>
        <form action={createContact} style={{ display: 'grid', gap: 10, marginTop: 10, maxWidth: 640 }}>
          <div className="row" style={{ gap: 8 }}>{[['negocio', 'Negocio'], ['cliente', 'Persona que busca']].map(([v, l], i) => <label key={v} className="row small" style={{ gap: 6 }}><input type="radio" name="kind" value={v} defaultChecked={i === 0} />{l}</label>)}</div>
          <label className="fld"><span>Nombre</span><input className="inp" name="name" required maxLength={80} placeholder="Ej: Inmobiliaria Los Álamos" /></label>
          <div className="halves">
            <label className="fld"><span>WhatsApp</span><input className="inp" name="whatsapp" inputMode="tel" /></label>
            <label className="fld"><span>Email</span><input className="inp" name="email" type="email" /></label>
          </div>
          <label className="fld"><span>Ciudad o zona</span><input className="inp" name="city" /></label>
          <button className="btn btn-primary sm" style={{ justifySelf: 'start' }}>Crear ficha</button>
          <p className="tiny muted" style={{ margin: 0 }}>Después, en la ficha, sumás al dueño, administradores y demás personas. Los inquilinos, propietarios y garantes los carga cada inmobiliaria en su Gestión.</p>
        </form>
      </details>
      <p className="tiny muted">{k.all_} fichas · {k.week} nuevas esta semana.</p>
    </>
  );
}

function gStatus(p: GRow) {
  if (p.role === 'inquilino') {
    if (!p.unit) return <span className="pill n">Sin contrato vigente</span>;
    return <><span className={`pill ${p.late ? 'w' : ''}`}>{p.late ? `${p.late} ${p.late === 1 ? 'cuota vencida' : 'cuotas vencidas'}` : 'Al día'}</span><div className="tiny muted" style={{ marginTop: 4 }}>{p.unit}</div></>;
  }
  if (p.role === 'propietario') return <span className="pill n">{p.units} {p.units === 1 ? 'propiedad' : 'propiedades'}</span>;
  return <span className="pill n">{p.guarantees ? `Garantiza ${p.guarantees} ${p.guarantees === 1 ? 'contrato' : 'contratos'}` : 'Sin contratos vigentes'}</span>;
}
