'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Un botón del menú lateral. Con `group` queda dentro de una sección plegable con ese título:
 * para sumar un botón nuevo alcanza con agregarlo a la lista con el `group` que corresponda
 * (o con uno nuevo, y la sección se crea sola en el orden en que aparece).
 */
export type NavItem = { href: string; label: string; count?: number; soon?: boolean; group?: string };

type Block = { group: string | null; items: NavItem[] };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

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
  /** Muestra el buscador de secciones. Por defecto aparece cuando hay más de 14 botones. */
  search?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const root = items[0]?.href;
  const isOn = (i: NavItem) =>
    i.href === root ? path === root || (!!rootSub && path.startsWith(root + rootSub)) : path === i.href || path.startsWith(i.href + '/');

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

  const storeKey = `iy_nav_${label}`;
  const activeGroup = items.find(isOn)?.group ?? null;
  // Abierta: la sección de la página actual, más las que la persona dejó abiertas (se recuerdan en este navegador).
  const [open, setOpen] = useState<Set<string>>(() => new Set(activeGroup ? [activeGroup] : []));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) || '[]') as string[];
      if (saved.length) setOpen((o) => new Set([...o, ...saved]));
    } catch {}
  }, [storeKey]);
  useEffect(() => {
    if (activeGroup) setOpen((o) => (o.has(activeGroup) ? o : new Set([...o, activeGroup])));
  }, [activeGroup]);
  const toggle = (g: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(g)) n.delete(g);
      else n.add(g);
      try { localStorage.setItem(storeKey, JSON.stringify([...n])); } catch {}
      return n;
    });

  // En el celular el menú es una fila que se desliza: la llevamos hasta el botón de la página actual.
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const n = nav.current;
    const a = n?.querySelector<HTMLElement>('a[aria-current="page"]');
    if (n && a && n.scrollWidth > n.clientWidth) n.scrollLeft = a.offsetLeft - n.offsetLeft - 16;
  }, [path]);

  const [q, setQ] = useState('');
  const showSearch = search ?? items.length > 14;
  const query = norm(q.trim());
  const match = (i: NavItem) => !query || norm(i.label).includes(query) || (!!i.group && norm(i.group).includes(query));
  const firstMatch = query ? items.find((i) => !i.soon && match(i)) : undefined;

  const link = (i: NavItem) => {
    if (i.soon) return <span key={i.href} className="soon" aria-disabled="true">{i.label}<span className="cnt soon-tag">Pronto</span></span>;
    const on = isOn(i);
    return (
      <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined} onClick={() => setQ('')}>
        <span className="lbl">{i.label}</span>
        {!!i.count && <span className="cnt">{i.count}</span>}
      </Link>
    );
  };

  return (
    <nav ref={nav} className="ap-side" aria-label={label}>
      {head}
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
      {blocks.map((b) => {
        const shown = b.items.filter(match);
        if (!shown.length) return null;
        if (b.group === null) return shown.map(link);
        const g = b.group;
        const isOpen = !!query || open.has(g);
        const pending = b.items.reduce((s, i) => s + (i.count || 0), 0);
        const id = `nav-${norm(g).replace(/[^a-z0-9]+/g, '-')}`;
        return (
          <div key={g} className={`grp${isOpen ? ' open' : ''}${g === activeGroup ? ' has-on' : ''}`}>
            <button type="button" className="grp-h" aria-expanded={isOpen} aria-controls={id} onClick={() => toggle(g)}>
              <span className="lbl">{g}</span>
              {!isOpen && pending > 0 && <span className="cnt">{pending}</span>}
              <svg className="chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <div className="grp-items" id={id}>{shown.map(link)}</div>
          </div>
        );
      })}
      {query && !firstMatch && <span className="nav-none">No hay nada con “{q.trim()}”</span>}
    </nav>
  );
}
