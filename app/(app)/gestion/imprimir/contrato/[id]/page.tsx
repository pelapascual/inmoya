import { notFound } from 'next/navigation';
import { db } from '@/lib/server/db';
import { requireGestion, type GContract } from '@/lib/server/gestion';
import { contractVars, templateOf } from '@/lib/server/gestion-docs';
import { render } from '@/lib/gestion-templates';
import { PrintBar } from '@/components/gestion/PrintBar';

export const metadata = { title: 'Contrato para imprimir' };

export default async function ImprimirContrato({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = await params;
  const { t } = await searchParams;
  const { biz } = await requireGestion();
  const c = db().prepare('SELECT * FROM g_contracts WHERE id = ? AND business_id = ?').get(Number(id), biz.id) as GContract | undefined;
  const tpl = templateOf(biz.id, t || 'b-vivienda');
  if (!c || !tpl) notFound();
  const text = render(tpl.body, contractVars(biz, c));
  return (
    <>
      <PrintBar back={`/gestion/contratos/${c.id}`} hint="Podés corregir el texto acá mismo antes de imprimir." />
      <article className="gsheet">
        <div className="gs-body" contentEditable suppressContentEditableWarning spellCheck={false}>{text}</div>
      </article>
    </>
  );
}
