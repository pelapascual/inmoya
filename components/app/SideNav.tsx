'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Un botón (fichita) del menú. Con `group` queda bajo el título de esa sección:
 * para sumar uno nuevo alcanza con agregarlo a la lista con el `group` que corresponda
 * (o con uno nuevo, y la sección se crea sola en el orden en que aparece).
 */
export type NavItem = {
  href: string;
  label: string;
  count?: number;
  soon?: boolean;
  group?: string;
  /** Emoji o símbolo corto que va adelante del nombre. */
  icon?: string;
  /** Pestañas o partes de adentro de la página: el buscador las encuentra y lleva directo. */
  subs?: { label: string; href: string }[];
  /** Otras palabras con las que alguien buscaría esta sección (no se muestran). */
  keys?: string;
};

type Hit = { href: string; label: string; icon?: string; where?: string; count?: number; score: number };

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
  const [sel, setSel] = useState(0);
  const qRef = useRef<HTMLInputElement>(null);
  const showSearch = search ?? big;
  const query = norm(q.trim());

  // Buscador: encuentra secciones, sus pestañas de adentro y palabras parecidas. Lo más parecido va primero.
  const hits = useMemo<Hit[]>(() => {
    if (!query) return [];
    const words = query.split(/\s+/);
    const score = (text: string, base: number) => {
      const t = norm(text);
      if (!words.every((w) => t.includes(w))) return 0;
      return base + (t.startsWith(words[0]) ? 2 : 0) + (t.split(/[^a-z0-9ñ]+/).some((x) => x.startsWith(words[0])) ? 1 : 0);
    };
    const out: Hit[] = [];
    for (const i of items) {
      if (i.soon) continue;
      const s1 = Math.max(score(i.label, 10), score(`${i.label} ${i.group ?? ''} ${i.keys ?? ''}`, 4));
      if (s1) out.push({ href: i.href, label: i.label, icon: i.icon, where: i.group, count: i.count, score: s1 });
      for (const sb of i.subs ?? []) {
        const s2 = score(sb.label, 8) || (words.length > 1 && !score(i.label, 1) ? score(`${sb.label} ${i.label}`, 5) : 0);
        if (s2 && sb.href !== i.href) out.push({ href: sb.href, label: sb.label, icon: i.icon, where: i.label, score: s2 });
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 12);
  }, [items, query]);
  useEffect(() => setSel(0), [query]);

  // Atajo: "/" o Ctrl+K enfoca el buscador desde cualquier lado.
  useEffect(() => {
    if (!showSearch) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
        setTimeout(() => qRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSearch]);
  const go = (href: string) => {
    setQ('');
    router.push(href);
  };
  const pending = items.reduce((s, i) => s + (i.count || 0), 0);

  const chip = (i: NavItem) => {
    if (i.soon) return <span key={i.href} className="chip soon" aria-disabled="true">{i.label}<span className="cnt soon-tag">Pronto</span></span>;
    return (
      <Link key={i.href} href={i.href} className="chip" aria-current={isOn(i) ? 'page' : undefined}>
        {i.icon && <span className="nav-ico" aria-hidden="true">{i.icon}</span>}
        {i.label}
        {!!i.count && <span className="cnt">{i.count}</span>}
      </Link>
    );
  };

  return (
    <nav className={`ap-side${big ? ' big' : ''}${open ? ' open' : ''}`} aria-label={label}>
      {head}
      {big && (
        <div className="nav-bar">
          <button type="button" className="nav-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              {open ? <path d="M4.5 4.5l9 9M13.5 4.5l-9 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /> : <path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
            </svg>
            <span className="t">{open ? 'Cerrar' : 'Menú'}</span>
            {!open && current && <span className="where">{current.icon ? current.icon + ' ' : ''}{current.label}</span>}
            {!open && pending > 0 && <span className="cnt">{pending}</span>}
          </button>
          {showSearch && !open && (
            <button
              type="button"
              className="nav-find"
              aria-label="Buscar en el menú"
              onClick={() => {
                setOpen(true);
                setTimeout(() => qRef.current?.focus(), 0);
              }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            </button>
          )}
        </div>
      )}
      <div className="nav-body">
        {showSearch && (
          <div className="nav-q-wrap">
            <svg className="nav-q-ico" width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M11 11l3.5 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
            <input
              ref={qRef}
              className="nav-q"
              type="search"
              placeholder="¿Qué buscás? Ej: alias, factura…"
              aria-label="Buscar en el menú"
              role="combobox"
              aria-expanded={!!query}
              aria-controls="nav-hits"
              aria-activedescendant={hits[sel] ? `nav-hit-${sel}` : undefined}
              autoComplete="off"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setSel((n) => Math.min(n + 1, hits.length - 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setSel((n) => Math.max(n - 1, 0)); }
                if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); go(hits[sel].href); }
                if (e.key === 'Escape') setQ('');
              }}
            />
            {!q && <kbd className="nav-q-kbd" aria-hidden="true">/</kbd>}
          </div>
        )}
        {query ? (
          hits.length ? (
            <ul className="nav-hits" id="nav-hits" role="listbox" aria-label="Resultados">
              {hits.map((h, n) => (
                <li key={h.href + h.label} id={`nav-hit-${n}`} role="option" aria-selected={n === sel}>
                  <Link href={h.href} onClick={() => setQ('')} onMouseEnter={() => setSel(n)}>
                    {h.icon && <span className="nav-ico" aria-hidden="true">{h.icon}</span>}
                    <span className="hl"><b>{h.label}</b>{h.where && <small>{h.where}</small>}</span>
                    {!!h.count && <span className="cnt">{h.count}</span>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <span className="nav-none">No encontré nada con “{q.trim()}”. Probá con otra palabra.</span>
          )
        ) : (
          blocks.map((b, n) => (
            <div key={b.group ?? `_${n}`} className="grp">
              {b.group && <div className="grp-t">{b.group}</div>}
              <div className="nav-chips">{b.items.map(chip)}</div>
            </div>
          ))
        )}
      </div>
    </nav>
  );
}
