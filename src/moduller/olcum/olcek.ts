import { measureFromKnownLength, measureFromRatio, type LengthUnit, type PdfMeasure } from '@embedpdf/engine-core';

export type Birim = Extract<LengthUnit, 'mm' | 'cm' | 'm' | 'in'>;
export const BIRIMLER: [Birim, string][] = [
  ['mm', 'mm'],
  ['cm', 'cm'],
  ['m', 'm'],
  ['in', 'inç'],
];
const MM: Record<string, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 };
/** PDF'in bir birimi kâğıtta 1/72 inçtir. */
const NOKTA_MM = 25.4 / 72;

export type Ayar = { birim: Birim; basamak: number };
const ANAHTAR = 'pafta-olcum';
export function ayarOku(): Ayar {
  try {
    const a = JSON.parse(localStorage.getItem(ANAHTAR)!);
    if (BIRIMLER.some(([b]) => b === a.birim) && [0, 1, 2, 3].includes(a.basamak)) return a;
  } catch {
    /* ilk kullanım ya da bozuk kayıt */
  }
  return { birim: 'mm', basamak: 1 };
}
export const ayarYaz = (a: Ayar) => localStorage.setItem(ANAHTAR, JSON.stringify(a));

/** Sayılar Türkçe yazılır: 1.250,5 mm */
function turkce(m: PdfMeasure): PdfMeasure {
  const cevir = (l: PdfMeasure['distance']) => l.map((b) => ({ ...b, thousands: '.', decimal: ',' }));
  return { ...m, distance: cevir(m.distance), area: cevir(m.area) };
}
const bicim = (a: Ayar) => ({ precision: 10 ** a.basamak });

export const orandan = (kagit: number, gercek: number, a: Ayar, userUnit = 1) => turkce(measureFromRatio(kagit, gercek, a.birim, { ...bicim(a), userUnit }));
/** `uzunluk`: sayfada çizilen çizginin PDF birimiyle boyu. */
export const uzunluktan = (uzunluk: number, gercek: number, a: Ayar) => turkce(measureFromKnownLength(uzunluk, { value: gercek, unit: a.birim }, bicim(a)));

/** "1:50" gibi; ölçek nereden gelmiş olursa olsun dönüşüm katsayısından hesaplanır. */
export function olcekYazisi(m: { subtype?: string; x?: PdfMeasure['x'] } | null | undefined): string {
  const x = m?.x?.[0];
  const mm = MM[x?.unit.trim() ?? ''];
  if (!x?.conversion || !mm) return 'bilinmiyor';
  const kat = (x.conversion * mm) / NOKTA_MM;
  const sayi = (n: number) => (Math.abs(n - Math.round(n)) < n * 0.0005 ? Math.round(n) : +n.toPrecision(4)).toLocaleString('tr', { maximumFractionDigits: 3 });
  return kat >= 0.9995 ? `1:${sayi(kat)}` : `${sayi(1 / kat)}:1`;
}

/** "1:50", "2 : 1", "1/2,5"; anlaşılmazsa null. */
export function oranOku(s: string): [number, number] | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*[:/]\s*(\d+(?:[.,]\d+)?)\s*$/.exec(s);
  const [k, g] = m ? [m[1], m[2]].map((x) => +x.replace(',', '.')) : [0, 0];
  return k > 0 && g > 0 ? [k, g] : null;
}
/** "1.250,5" ve "1250.5" aynı sayıdır. */
export const sayiOku = (s: string) => {
  const t = s.trim();
  const n = +(t.includes(',') ? t.replaceAll('.', '').replace(',', '.') : t);
  return n > 0 && Number.isFinite(n) ? n : null;
};
