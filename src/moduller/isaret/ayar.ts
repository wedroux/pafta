import type { AnnotationCapability } from '@embedpdf/react/annotation';

export const RENKLER = {
  highlight: [
    { ad: 'Sarı', renk: '#ffd54a' },
    { ad: 'Yeşil', renk: '#7fd491' },
    { ad: 'Mavi', renk: '#7db9f5' },
    { ad: 'Pembe', renk: '#f59ab8' },
  ],
  cizgi: [
    { ad: 'Kırmızı', renk: '#d8452b' },
    { ad: 'Mavi', renk: '#1f4fa3' },
    { ad: 'Yeşil', renk: '#23804f' },
    { ad: 'Siyah', renk: '#1d2b28' },
  ],
};

export const KALINLIK = [
  [1, 'İnce'],
  [2, 'Orta'],
  [4, 'Kalın'],
] as const;
export const BOY = [
  [10, 'Küçük', 'K'],
  [14, 'Orta', 'O'],
  [20, 'Büyük', 'B'],
] as const;

export type Ayar = { color?: string; strokeWidth?: number; fontSize?: number; dolu?: boolean };
const ANAHTAR = 'pafta-isaret';

function oku(): Record<string, Ayar> {
  const temiz: Record<string, Ayar> = {};
  try {
    for (const [id, v] of Object.entries<Ayar>(JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}'))) {
      const a: Ayar = {};
      if (/^#[0-9a-f]{6}$/i.test(v.color ?? '')) a.color = v.color;
      if (KALINLIK.some(([k]) => k === v.strokeWidth)) a.strokeWidth = v.strokeWidth;
      if (BOY.some(([k]) => k === v.fontSize)) a.fontSize = v.fontSize;
      if (typeof v.dolu === 'boolean') a.dolu = v.dolu;
      temiz[id] = a;
    }
  } catch {
    /* bozuk kayıt: varsayılanlar */
  }
  return temiz;
}

/** Dolgu, çizgi renginin açık tonudur; çarpma karışımıyla alttaki yazı okunur kalır. */
const acik = (renk: string) => '#' + [1, 3, 5].map((i) => Math.round(255 - (255 - parseInt(renk.slice(i, i + 2), 16)) * 0.22).toString(16).padStart(2, '0')).join('');

/** Ayarın motordaki karşılığı. Metin kutusunda renk yazının rengidir. */
export function yama(tur: string, a: Ayar, renk = a.color): Record<string, unknown> {
  const y: Record<string, unknown> = {};
  if (tur === 'free-text') {
    // `color` yazılmazsa dosyadaki yazı tanımı (/DA) eski renkte kalır ve başka programlar onu kullanır.
    if (a.color) Object.assign(y, { color: a.color, fontColor: a.color });
    if (a.fontSize) y.fontSize = a.fontSize;
    return y;
  }
  if (a.color) y.color = a.color;
  // Ölçü çizgisinin ok başları doludur, çizgiyle aynı renkte kalmalı.
  if (a.color && tur === 'distance') y.interiorColor = a.color;
  if (a.strokeWidth) y.strokeWidth = a.strokeWidth;
  if (tur === 'square' || tur === 'circle') {
    const dolu = a.dolu;
    if (dolu !== undefined) Object.assign(y, { interiorColor: dolu && renk ? acik(renk) : null, blendMode: dolu ? 'multiply' : 'normal' });
  }
  return y;
}

/** Aracın son seçilen ayarını açık belgeye uygular. */
export function uygula(isaret: AnnotationCapability, tur: string) {
  const a = oku()[tur];
  if (a) isaret.tools.updateDefaults(tur, yama(tur, a, a.color ?? (isaret.tools.getDefaults(tur).color as string)));
}

export function hatirla(tur: string, ek: Ayar) {
  const hepsi = oku();
  hepsi[tur] = { ...hepsi[tur], ...ek };
  localStorage.setItem(ANAHTAR, JSON.stringify(hepsi));
}

/** İşaretin hangi araçla çizildiği; ok da çizgi türündendir. */
const OLCU: Record<string, string> = { 'line-dimension': 'distance', 'polyline-dimension': 'perimeter', 'polygon-dimension': 'area' };
export const aracTuru = (a: { subtype: string; intent?: string | null; lineEndings?: { end?: string } }) =>
  OLCU[a.intent ?? ''] ? OLCU[a.intent!] : a.subtype === 'line' && a.lineEndings?.end && a.lineEndings.end !== 'none' ? 'arrow' : a.subtype === 'text' ? 'note' : a.subtype;
