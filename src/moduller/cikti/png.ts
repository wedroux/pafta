// Sayfa başına bir PNG.
import type { Baglam } from '../../modul';
import { motorAc, type Ilerle } from './yapi';
import type { Cikan } from './yaz';

export async function png(b: Baglam, nolar: number[], dpi: number, o: { ilerle: Ilerle; iptal: AbortSignal }): Promise<Cikan[]> {
  // Resimlerin hepsi yazılana kadar bellekte durur.
  const sinir = dpi > 150 ? 200 : 600;
  if (nolar.length > sinir) throw `${dpi} dpi için bir seferde en çok ${sinir} sayfa. Daha küçük bir aralık yaz.`;
  const d = await motorAc(b);
  try {
    const { pages } = await d.pages.list();
    const sonuc: Cikan[] = [];
    for (const [i, no] of nolar.entries()) {
      o.iptal.throwIfAborted();
      o.ilerle(i, nolar.length);
      const s = pages[no - 1];
      const resim = await d.page(s.ref).render.image({ viewport: { kind: 'scale', scale: (dpi / 72) * (s.userUnit || 1) }, rotation: s.rotation });
      const hane = String(pages.length).length;
      sonuc.push({ ad: `${b.ad}-s${String(no).padStart(hane, '0')}.png`, veri: new Uint8Array(await (await resim.blob()).arrayBuffer()) });
    }
    return sonuc;
  } finally {
    await d.close();
  }
}
