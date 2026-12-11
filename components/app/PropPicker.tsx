'use client';
import { useRouter } from 'next/navigation';

export function PropPicker({ options, value, days }: { options: { id: number; label: string }[]; value: number; days: number }) {
  const router = useRouter();
  return (
    <label className="fld" style={{ flex: '1 1 280px' }}>
      <span>Propiedad</span>
      <select className="inp" value={value || ''} onChange={(e) => router.push(`/panel/estadisticas?d=${days}${e.target.value ? '&p=' + e.target.value : ''}`)}>
        <option value="">Todas mis propiedades</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
  );
}
