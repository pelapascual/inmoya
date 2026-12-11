'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type NavItem = { href: string; label: string; count?: number };

export function SideNav({ items, label, head }: { items: NavItem[]; label: string; head: React.ReactNode }) {
  const path = usePathname();
  const root = items[0]?.href;
  return (
    <nav className="ap-side" aria-label={label}>
      {head}
      {items.map((i) => {
        const on = i.href === root ? path === root || path.startsWith(root + '/propiedades') : path === i.href || path.startsWith(i.href + '/');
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
