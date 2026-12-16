type P = { size?: number; className?: string };
const base = (size = 20) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IconHeart = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 20s-7-4.4-9.2-9C1.4 8 3.2 4.5 6.6 4.5c2 0 3.4 1.2 4.1 2.4h.6c.7-1.2 2.1-2.4 4.1-2.4 3.4 0 5.2 3.5 3.8 6.5C19 15.6 12 20 12 20z" /></svg>
);
export const IconHeartFill = ({ size, className }: P) => (
  <svg {...base(size)} className={className} fill="currentColor"><path d="M12 20s-7-4.4-9.2-9C1.4 8 3.2 4.5 6.6 4.5c2 0 3.4 1.2 4.1 2.4h.6c.7-1.2 2.1-2.4 4.1-2.4 3.4 0 5.2 3.5 3.8 6.5C19 15.6 12 20 12 20z" /></svg>
);
export const IconPlay = ({ size }: P) => (
  <svg {...base(size)} fill="currentColor" stroke="none"><path d="M8 5.5v13l11-6.5z" /></svg>
);
export const IconSearch = ({ size }: P) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
export const IconMenu = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 7h16M4 12h16M4 17h16" /></svg>
);
export const IconClose = ({ size }: P) => (
  <svg {...base(size)}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconHouse = ({ size }: P) => (
  <svg {...base(size)}><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></svg>
);
export const IconBuilding = ({ size }: P) => (
  <svg {...base(size)}><rect x="5" y="3" width="14" height="18" rx="1" /><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1" /></svg>
);
export const IconInstagram = ({ size }: P) => (
  <svg {...base(size)}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" /></svg>
);
export const IconVideo = ({ size }: P) => (
  <svg {...base(size)}><rect x="3" y="6" width="13" height="12" rx="2" /><path d="m16 10 5-3v10l-5-3" /></svg>
);
export const Icon360 = ({ size }: P) => (
  <svg {...base(size)}><ellipse cx="12" cy="12" rx="9" ry="4" /><path d="M12 3v3M12 18v3" /><circle cx="12" cy="12" r="1.5" /></svg>
);
export const IconFilter = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 6h16M7 12h10M10 18h4" /></svg>
);
export const IconWhatsapp = ({ size }: P) => (
  <svg {...base(size)}><path d="M4 20l1.3-3.8A8 8 0 1 1 8 19z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z" /></svg>
);
export const IconShare = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3v12" /><path d="m7.5 7.5 4.5-4.5 4.5 4.5" /><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12" /></svg>
);
export const IconPhone = ({ size }: P) => (
  <svg {...base(size)}><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>
);
export const IconBell = ({ size }: P) => (
  <svg {...base(size)}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
);
export const IconGrid = ({ size }: P) => (
  <svg {...base(size)}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></svg>
);
export const IconQr = ({ size }: P) => (
  <svg {...base(size)}><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="14" y="3.5" width="6.5" height="6.5" rx="1" /><rect x="3.5" y="14" width="6.5" height="6.5" rx="1" /><path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M17.5 17.5h3v3h-3z" /></svg>
);
