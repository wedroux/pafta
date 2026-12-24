import { Simge, type SimgeAdi } from '../../Simge';

/** Ortak simge takımında olmayanlar; aynı çizgi dili. */
const YOL = {
  ustu: 'M17 7c-1-2-3-3-5-3-3 0-5 1.5-5 4M7 16c0 2.5 2 4 5 4s5-1.500 5-4M4 12h16',
  dalgali: 'M7 4v6a5 5 0 0 0 10 0V4M3 20c1.500-2 3-2 4.500 0s3 2 4.500 0 3-2 4.500 0 3 2 4.500 0',
  metin: 'M4 7V4h16v3M12 4v16M9 20h6',
  ok: 'M5 19 19 5M9 5h10v10',
  cizgi: 'M5 19 19 5',
  kutu: 'M4 6h16v12H4z',
  daire: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z',
  duzenle: 'M4 20l1-4L16 5l3 3L8 19zM13 20h7',
  yerimi: 'M6 4h12v17l-6-4.500L6 21zM12 7v6M9 10h6',
  imza: 'M3 19h18M5 15c3-8 5-11 6.500-9.500S9 13 8 14.500s3-3 4.500-3 0 3.500 1 3.500 2-2 3.500-2',
} as const;

export type Ad = keyof typeof YOL | SimgeAdi;

export const Im = ({ ad, boy = 20 }: { ad: Ad; boy?: number }) =>
  ad in YOL ? (
    <svg width={boy} height={boy} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={YOL[ad as keyof typeof YOL]} />
    </svg>
  ) : (
    <Simge ad={ad as SimgeAdi} boy={boy} />
  );
