'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

/**
 * Un botón (fichita) del menú. Con `group` queda bajo el título de esa sección:
 * para sumar uno nuevo alcanza con agregarlo a la lista con el `group` que corresponda
 * (o con uno nuevo, y la sección se crea sola en el orden en que aparece).
 */
export type NavItem = { href: string; label: string; count?: number; soon?: boolean; group?: string };

type Block = { group: string | null; items: NavItem[] };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Menú de fichitas que se acomodan en varias filas, así se ve todo sin deslizar.
 * En la compu va a la izquierda. En el celular, si el menú es largo (más de 14 fichitas)
 * queda un botón "Menú" que despliega todas las fichitas; si es corto se muestran directamente.
 */
export function SideNav({
  items,
  label,
  head,
  rootSub = '/propiedades',
  search,
}: {
  items: NavItem[];
  label: string;
  head: React.ReactNode;
  rootSub?: string | null;
  /** Muestra el buscador. Por defecto aparece cuando hay más de 14 fichitas. */
  search?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const root = items[0]?.href;
  const isOn = (i: NavItem) =>
    i.href === root ? path === root || (!!rootSub && path.startsWith(root + rootSub)) : path === i.href || path.startsWith(i.href + '/');
  const big = items.length > 14;
  const current = items.find(isOn);

  // Los botones sin grupo van sueltos; los que tienen grupo se juntan en su sección, en el orden en que aparece por primera vez.
  const blocks = useMemo(() => {
    const out: Block[] = [];
    const byGroup = new Map<string, Block>();
    for (const i of items) {
      if (!i.group) {
        const last = out[out.length - 1];
        if (last && last.group === null) last.items.push(i);
        else out.push({ group: null, items: [i] });
        continue;
      }
      let b = byGroup.get(i.group);
      if (!b) {
        b = { group: i.group, items: [] };
        byGroup.set(i.group, b);
        out.push(b);
      }
      b.items.push(i);
    }
    return out;
  }, [items]);

  // En el celular, el menú largo se abre con un botón y se cierra solo al cambiar de página.
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  const [q, setQ] = useState('');
  const showSearch = search ?? big;
  const query = norm(q.trim());
  const match = (i: NavItem) => !query || norm(i.label).includes(query) || (!!i.group && norm(i.group).includes(query));
  const firstMatch = query ? items.find((i) => !i.soon && match(i)) : undefined;
  const pending = items.reduce((s, i) => s + (i.count || 0), 0);

  const chip = (i: NavItem) => {
    if (i.soon) return <span key={i.href} className="chip soon" aria-disabled="true">{i.label}<span className="cnt soon-tag">Pronto</span></span>;
    return (
      <Link key={i.href} href={i.href} className="chip" aria-current={isOn(i) ? 'page' : undefined} onClick={() => setQ('')}>
        {i.label}
        {!!i.count && <span className="cnt">{i.count}</span>}
      </Link>
    );
  };

  return (
    <nav className={`ap-side${big ? ' big' : ''}${open ? ' open' : ''}`} aria-label={label}>
      {head}
      {big && (
        <button type="button" className="nav-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            {open ? <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : <path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
          </svg>
          <span className="t">{open ? 'Cerrar menú' : 'Menú'}</span>
          {!open && current && <span className="where">{current.label}</span>}
          {!open && pending > 0 && <span className="cnt">{pending}</span>}
        </button>
      )}
      <div className="nav-body">
        {showSearch && (
          <input
            className="nav-q"
            type="search"
            placeholder="Buscar en el menú…"
            aria-label="Buscar en el menú"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && firstMatch) {
                router.push(firstMatch.href);
                setQ('');
              }
              if (e.key === 'Escape') setQ('');
            }}
          />
        )}
        {blocks.map((b, n) => {
          const shown = b.items.filter(match);
          if (!shown.length) return null;
          return (
            <div key={b.group ?? `_${n}`} className="grp">
              {b.group && <div className="grp-t">{b.group}</div>}
              <div className="chips">{shown.map(chip)}</div>
            </div>
          );
        })}
        {query && !firstMatch && <span className="nav-none">No hay nada con “{q.trim()}”</span>}
      </div>
    </nav>
  );
}
