import Link from 'next/link';
import { LEGAL } from '@/lib/legal';

function inline(t: string) {
  return t.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((s, i) =>
    s.startsWith('**') ? <b key={i}>{s.slice(2, -2)}</b> : s.startsWith('*') && s.length > 2 ? <i key={i}>{s.slice(1, -1)}</i> : s,
  );
}

export function LegalPage({ slug }: { slug: keyof typeof LEGAL }) {
  const d = LEGAL[slug];
  const lines = d.body.trim().split('\n');
  const out: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const l = lines[i];
    if (l.startsWith('- ')) {
      const items: string[] = [];
      while (lines[i]?.startsWith('- ')) items.push(lines[i++].slice(2));
      out.push(<ul key={i}>{items.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>);
    } else if (l.startsWith('|')) {
      const rows: string[][] = [];
      while (lines[i]?.startsWith('|')) rows.push(lines[i++].slice(1, -1).split('|'));
      out.push(<div key={i} className="tbl-wrap"><table className="legal-tbl"><thead><tr>{rows[0].map((c, j) => <th key={j}>{c}</th>)}</tr></thead><tbody>{rows.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>);
    } else {
      out.push(l.startsWith('## ') ? <h2 key={i}>{l.slice(3)}</h2> : <p key={i}>{inline(l)}</p>);
      i++;
    }
  }
  return (
    <main className="wrap legal-page">
      <p className="legal-draft">Borrador: estos textos están en revisión por un abogado. Lo que figura entre corchetes se completa al terminar esa revisión.</p>
      <h1>{d.title}</h1>
      {d.intro && <p className="muted">{d.intro}</p>}
      <p className="legal-key"><b>inmoya es un medio de publicidad y visualización.</b> Cada aviso lo publica y gestiona su anunciante.</p>
      {out}
      <nav className="legal-nav">
        {Object.values(LEGAL).filter((x) => x.slug !== slug).map((x) => <Link key={x.slug} href={`/${x.slug}`}>{x.title}</Link>)}
        <Link href="/seguridad">Cómo evitar estafas</Link>
      </nav>
    </main>
  );
}
