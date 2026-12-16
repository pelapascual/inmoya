// Ilustraciones vectoriales propias de cada zona (se dibujan en SVG: pesan casi nada y se ven nítidas en cualquier pantalla).
import type { ZoneId } from './types';

export interface Shape { d: string; f: string; s?: string }

const C = (cx: number, cy: number, r: number) => 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0z';
export const ZONE_ART: Record<ZoneId, { bg: string; ink: string; shapes: Shape[] }> = {
  ciudad: { bg: '#C9D7EA', ink: '#34508A', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#8FA3BF' },
    { d: 'M-32 14v-30h14v30z', f: '#7189AD' }, { d: 'M-14 14v-48h18v48z', f: '#4F6890' }, { d: 'M8 14v-36h14v36z', f: '#6F86AA' }, { d: 'M24 14v-22h10v22z', f: '#94A8C4' },
    { d: 'M-10 -28h4v4h-4zM-2 -28h4v4h-4zM-10 -18h4v4h-4zM-2 -18h4v4h-4zM-10 -8h4v4h-4zM-2 -8h4v4h-4zM-28 -10h3v3h-3zM-23 -10h3v3h-3zM12 -16h3v3h-3zM17 -16h3v3h-3zM12 -6h3v3h-3zM17 -6h3v3h-3z', f: '#F4F7FB' },
    { d: 'M-1 -34v-10l7 3-7 3', f: '#E2A93B' }
  ] },
  gc: { bg: '#F3DDB0', ink: '#8A4B0A', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#C99A4A' },
    { d: 'M-30 14v-16l11-10 11 10v16z', f: '#E8B04B' }, { d: 'M-32 -2l13-12 13 12', f: 'none', s: '#9A5B12' },
    { d: 'M2 14v-22l13-12 13 12v22z', f: '#D68A1E' }, { d: 'M0 -8l15-14 15 14', f: 'none', s: '#8A4B0A' },
    { d: 'M-22 14v-7h6v7zM11 14v-9h7v9z', f: '#7A4A14' }, { d: 'M8 -6h5v5h-5zM18 -6h5v5h-5z', f: '#FFF4DC' },
    { d: C(32, -14, 7), f: '#5E9C4E' }, { d: 'M31 -8h2v22h-2z', f: '#6B4A2A' }
  ] },
  guay: { bg: '#F6D2BC', ink: '#9A3412', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#C98A63' },
    { d: 'M-26 14v-20h40v20z', f: '#F0E2D2' },
    { d: 'M-30 -6l6-12h8l-2 12zM-18 -6l2-12h8l2 12zM-6 -6l-2-12h8l6 12z', f: '#E8743B' }, { d: 'M-24 -6l4-12h4l-2 12zM-12 -6l0-12h4l2 12zM0 -6l-2-12h4l4 12z', f: '#FFFFFF' },
    { d: 'M-20 2h10v8h-10zM-6 2h10v8h-10z', f: '#C9622D' }, { d: C(-15, 0, 3) + C(-9, 0, 3) + C(-1, 0, 3), f: '#E23D3D' },
    { d: 'M18 14v-14h16v14z', f: '#B9783E' }, { d: 'M-38 22c8-4 14 4 22 0s14 4 22 0 14 4 22 0', f: 'none', s: '#4E9AC7' }
  ] },
  lasheras: { bg: '#E5D3BF', ink: '#6B4423', shapes: [
    { d: 'M-42 16L-14 -24L0 -6L12 -18L42 16z', f: '#A47148' }, { d: 'M-14 -24L-7 -14L-12 -10L-18 -17z', f: '#F5EDE3' },
    { d: 'M12 -18v-18', f: 'none', s: '#4A3523' }, { d: 'M12 -36l12 4-12 4z', f: '#5A86C2' }, { d: 'M12 -30l12 0-12 4z', f: '#FFFFFF' },
    { d: 'M-40 16h80v3h-80z', f: '#8A5A36' }, { d: C(-26, 8, 5) + C(26, 8, 5), f: '#7A9A4C' }
  ] },
  maipu: { bg: '#E8CFDA', ink: '#7B2D4E', shapes: [
    { d: 'M-36 14h72v4h-72z', f: '#8C4A66' },
    { d: 'M-32 10h28M-32 2h28M-32 -6h28', f: 'none', s: '#6E9E3A' },
    { d: C(-26, 6, 3) + C(-18, -2, 3) + C(-10, 6, 3) + C(-22, -10, 3) + C(-8, -10, 3), f: '#7B2D4E' },
    { d: 'M6 14c-3-8-3-24 0-32h22c3 8 3 24 0 32z', f: '#A0623E' }, { d: 'M5 -8h24M5 6h24', f: 'none', s: '#5C3520' },
    { d: C(17, -1, 4), f: '#5C3520' }
  ] },
  chacras: { bg: '#CFE6CF', ink: '#2F6B3A', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#6E9E5A' },
    { d: 'M-30 10c-6-14-6-34 0-44c6 10 6 30 0 44z', f: '#3F8F4E' }, { d: 'M-16 10c-5-12-5-30 0-38c5 8 5 26 0 38z', f: '#57A863' }, { d: 'M28 10c-6-14-6-34 0-44c6 10 6 30 0 44z', f: '#3F8F4E' },
    { d: 'M-4 14v-14l12-10 12 10v14z', f: '#F2E6CF' }, { d: 'M-6 1l14-12 14 12', f: 'none', s: '#B5652B' }, { d: 'M5 14v-7h6v7z', f: '#B5652B' }
  ] },
  nvacba: { bg: '#D9D3EE', ink: '#4B3F8F', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#9C93C9' },
    { d: 'M-30 14v-40h14v40z', f: '#6E63AE' }, { d: 'M-12 14v-52h16v52z', f: '#4B3F8F' }, { d: 'M8 14v-30h12v30z', f: '#857BC0' },
    { d: 'M-26 -20h3v3h-3zM-21 -20h3v3h-3zM-26 -10h3v3h-3zM-21 -10h3v3h-3zM-8 -30h3v3h-3zM-2 -30h3v3h-3zM-8 -18h3v3h-3zM-2 -18h3v3h-3zM11 -8h3v3h-3zM16 -8h3v3h-3z', f: '#F6F4FC' },
    { d: C(30, 4, 8), f: '#5E9C4E' }, { d: 'M29 10h2v4h-2z', f: '#6B4A2A' }
  ] },
  cerro: { bg: '#F4D9D6', ink: '#8F3B34', shapes: [
    { d: 'M-38 14h76v4h-76z', f: '#C98A84' },
    { d: 'M-24 14v-14l12-10 12 10v14z', f: '#F6E7DA' }, { d: 'M-26 1l14-12 14 12', f: 'none', s: '#B0453B' }, { d: 'M-15 14v-7h6v7z', f: '#B0453B' },
    { d: C(-32, 0, 7) + C(16, -4, 9) + C(30, 2, 7), f: '#5E9C4E' }, { d: 'M15 4h2v10h-2zM29 8h2v6h-2z', f: '#6B4A2A' },
    { d: C(10, -4, 2) + C(20, -10, 2) + C(26, 0, 2), f: '#E35D8C' }
  ] },
  brc: { bg: '#CFE3EE', ink: '#215E7E', shapes: [
    { d: 'M-44 4L-22 -28L-8 -10L8 -34L44 4z', f: '#7E93A8' }, { d: 'M-22 -28L-16 -19L-22 -17L-27 -21zM8 -34L16 -23L9 -21L2 -27z', f: '#FFFFFF' },
    { d: 'M-44 4h88v14h-88z', f: '#4E9AC7' }, { d: 'M-36 10h20M-6 13h22M22 9h16', f: 'none', s: '#CDE7F5' },
    { d: 'M-14 4v-10l8-6 8 6v10z', f: '#8A5A36' }, { d: 'M-16 -5l10-8 10 8', f: 'none', s: '#5A3A22' }
  ] },
  llao: { bg: '#D3E6D8', ink: '#2E5E3E', shapes: [
    { d: 'M-44 6L-24 -26L-10 -8L10 -32L44 6z', f: '#8696A8' }, { d: 'M10 -32L17 -22L10 -20L4 -26z', f: '#FFFFFF' },
    { d: 'M-44 6h88v12h-88z', f: '#3F8FB6' },
    { d: 'M-34 6l6-18 6 18zM-24 6l5-14 5 14zM24 6l6-18 6 18zM32 6l4-12 4 12z', f: '#2E6B40' },
    { d: 'M-8 6v-12l10-8 10 8v12z', f: '#C77D45' }, { d: 'M-10 -5l12-10 12 10', f: 'none', s: '#7A3E1E' }
  ] },
  lujan: { bg: '#DCE5C8', ink: '#4A5F2A', shapes: [
    { d: 'M-44 8L-20 -30L-6 -12L10 -36L44 8z', f: '#8C9BB0' }, { d: 'M-20 -30L-14 -20L-20 -18L-25 -22zM10 -36L19 -24L12 -22L5 -28z', f: '#FFFFFF' },
    { d: 'M-40 8h80v10h-80z', f: '#B6C98A' },
    { d: 'M-36 11h72M-36 15h72', f: 'none', s: '#6E9E3A' }, { d: C(-24, 11, 2) + C(-8, 15, 2) + C(8, 11, 2) + C(24, 15, 2), f: '#7B2D4E' }
  ] }
};
