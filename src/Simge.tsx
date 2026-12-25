const YOL = {
  oku: 'M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5zM12 6v13.5',
  imza: 'M3 20h18M4 15c3-9 6-12 7.500-10.500S9 14 8 15.500 11 11 12.500 11s-.5 4 1 4 2-2.500 3.500-2.500.5 2 3 2',
  birlestir: 'M4 4h9v12H4zM11 8h9v12h-9z',
  sayfalar: 'M4 4h6v7H4zM14 4h6v7h-6zM4 14h6v6H4zM14 17h6M17 14v6',
  geri: 'M15 5l-7 7 7 7',
  liste: 'M4 6h16M4 12h11M4 18h14',
  ara: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 20 20',
  arti: 'M12 5v14M5 12h14',
  eksi: 'M5 12h14',
  imlec: 'M6 3.500 18.500 11l-5.500 1.500L10.500 18z',
  vurgu: 'M4 20h16M8 16l-1.500-3.500L15 4l4 4-8.500 8.500zM12.500 6.500l4 4',
  altcizgi: 'M7 4v7a5 5 0 0 0 10 0V4M5 20h14',
  not: 'M4 4h16v11l-5 5H4zM20 15h-5v5M8 9h8M8 13h4',
  kalem: 'M4 20l1-4.500L16 4.500 19.500 8 8.500 19zM13.500 7l3.500 3.500',
  sor: 'M5 4h14v12h-7l-5 4v-4H5zM10 8.500c0-2.500 4-2.500 4 0 0 1.500-2 1.500-2 3M12 13.500v.1',
  sil: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  gunes: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  ay: 'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z',
  ev: 'M4 11l8-7 8 7v9h-6v-6h-4v6H4z',
  kapa: 'M6 6l12 12M18 6L6 18',
  sigdir: 'M3 5v14M21 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3',
  tutamak: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  cevir: 'M3 6h10M8 4v2M5 6c.5 4 3 6.500 7 8M11 6c-.5 4-3 6.500-7 8M12 20l4-10 4 10M13.500 17h5',
  olcu: 'M3 8.500h18v7H3zM7 8.500V12M11 8.500V12M15 8.500V12M19 8.500V12',
  yazdir: 'M7 9V3.500h10V9M7 17H4V9h16v8h-3M7 14h10v6.500H7zM16.500 11.500h.1',
  yukari: 'M6 14l6-6 6 6',
  asagi: 'M6 10l6 6 6-6',
} as const;

export type SimgeAdi = keyof typeof YOL;

export const Simge = ({ ad, boy = 20 }: { ad: SimgeAdi; boy?: number }) => (
  <svg width={boy} height={boy} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={boy > 24 ? 1.3 : 1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    <path d={YOL[ad]} />
  </svg>
);
