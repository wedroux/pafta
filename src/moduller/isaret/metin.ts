import type { DocumentHandle, PageRef } from '@embedpdf/core';

export type Okuyucu = Map<number, ReturnType<ReturnType<DocumentHandle['page']>['text']['layout']>>;
type Nokta = { x: number; y: number };
type Dortgen = { upperLeft: Nokta; upperRight: Nokta; lowerLeft: Nokta; lowerRight: Nokta };
type Kutu = Nokta & { width: number; height: number };

const koseler = (k: Kutu | Dortgen): Nokta[] =>
  'width' in k ? [k, { x: k.x + k.width, y: k.y + k.height }] : [k.upperLeft, k.upperRight, k.lowerLeft, k.lowerRight];
const sinir = (k: Kutu | Dortgen) => {
  const x = koseler(k).map((n) => n.x);
  const y = koseler(k).map((n) => n.y);
  return { x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) };
};

/** İşaretin ilk satırının altındaki metin: ortası ilk dörtgene düşen harfler. */
export async function sayfaMetni(belge: DocumentHandle, okuyucu: Okuyucu, a: { page: PageRef; quadPoints?: unknown }) {
  const sayfa = belge.page(a.page);
  let istek = okuyucu.get(a.page.objectNumber);
  if (!istek) okuyucu.set(a.page.objectNumber, (istek = sayfa.text.layout()));
  const q = sinir((a.quadPoints as Dortgen[])[0]);
  let bas = Infinity;
  let son = -1;
  for (const satir of (await istek).runs)
    (satir.glyphs as { loose: Kutu | Dortgen }[]).forEach((g, i) => {
      const k = sinir(g.loose);
      const x = (k.x0 + k.x1) / 2;
      const y = (k.y0 + k.y1) / 2;
      if (x < q.x0 || x > q.x1 || y < q.y0 || y > q.y1) return;
      bas = Math.min(bas, satir.start + i);
      son = Math.max(son, satir.start + i);
    });
  return son < 0 ? '' : (await sayfa.text.slice({ start: bas, count: son - bas + 1 })).replace(/\s+/g, ' ').trim();
}
