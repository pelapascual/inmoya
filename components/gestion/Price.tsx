import { money } from '@/lib/gestion';

/** Precio del abono: si hay descuento, muestra el de lista tachado y el que se paga. */
export function GPrice({ p, iva = '' }: { p: { list: number; off: number; final: number; bonus?: number }; iva?: string }) {
  if (!p.off) return <b>{money(p.list)} por mes{iva}</b>;
  return (
    <>
      <s className="ges-old">{money(p.list)}</s> <b>{money(p.final)} por mes{iva}</b> <span className="ges-off">{p.bonus ? `${p.off}% off con tu bonificación` : `${p.off}% off de lanzamiento`}</span>
    </>
  );
}
