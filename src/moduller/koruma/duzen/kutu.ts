// "Boş kenarları bul": sayfayı düşük çözünürlükte çizip mürekkebin kutusunu arar.
import type { DocumentHandle } from '@embedpdf/engine-core/runtime';
import { ciz } from '../uygula';

export type Kutu = { left: number; bottom: number; right: number; top: number };

/** Kutu PDF koordinatındadır; boş sayfada null. */
export async function icerikKutusu(d: DocumentHandle, sira: number): Promise<Kutu | null> {
  const p = (await d.pages.list()).pages[sira];
  const olcek = Math.min(1, 500 / Math.max(p.size.width, p.size.height));
  const r = await ciz(d.page(p.ref), { viewport: { kind: 'scale', scale: olcek } });
  const v = new Uint8Array(r.data);
  const sutun = new Uint16Array(r.width);
  const satir = new Uint16Array(r.height);
  for (let y = 0; y < r.height; y++)
    for (let x = 0; x < r.width; x++) {
      const i = (y * r.width + x) * 4;
      // Tarama sayfalarındaki kâğıt grisi boş sayılır.
      if (v[i + 3] > 128 && Math.min(v[i], v[i + 1], v[i + 2]) < 200) {
        sutun[x]++;
        satir[y]++;
      }
    }
  // Tek piksellik lekeler kenarı belirlemesin.
  const dolu = (n: number) => n >= 2;
  const x0 = sutun.findIndex(dolu);
  const y0 = satir.findIndex(dolu);
  if (x0 < 0 || y0 < 0) return null;
  const x1 = sutun.findLastIndex(dolu) + 1;
  const y1 = satir.findLastIndex(dolu) + 1;
  const pay = 8;
  const k = p.pdfCropBox;
  const gx = r.width / p.size.width;
  return {
    left: Math.max(k.left, k.left + x0 / gx - pay),
    right: Math.min(k.right, k.left + x1 / gx + pay),
    top: Math.min(k.top, k.top - y0 / gx + pay),
    bottom: Math.max(k.bottom, k.top - y1 / gx - pay),
  };
}
