'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { href: string; label: string; count?: number; soon?: boolean };

export function SideNav({ items, label, head, rootSub = '/propiedades' }: { items: NavItem[]; label: string; head: React.ReactNode; rootSub?: string | null }) {
  const path = usePathname();
  const root = items[0]?.href;
  return (
    <nav className="ap-side" aria-label={label}>
      {head}
      {items.map((i) => {
        if (i.soon) return <span key={i.href} className="soon" aria-disabled="true">{i.label}<span className="cnt soon-tag">Pronto</span></span>;
        const on = i.href === root ? path === root || (!!rootSub && path.startsWith(root + rootSub)) : path === i.href || path.startsWith(i.href + '/');
        return (
          <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}>
            {i.label}
            {!!i.count && <span className="cnt">{i.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
