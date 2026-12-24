import { useEffect, useRef, useState } from 'react';
import type { PDFDocument } from '@cantoo/pdf-lib';
import { useBaglam } from '../../../modul';
import { motorda, sayfaListesi } from '../belge';
import { ciz } from '../uygula';

/**
 * Seçilen sayfaların küçük canlı önizlemesi. İşlem gerçek çıktıyla aynı koddan geçer:
 * sayfalar ayrılır, `yap` uygulanır, sonuç motorla çizilir.
 */
export function Onizleme({ sayfalar, yap, anahtar, duz }: { sayfalar: number[]; yap: (d: PDFDocument) => Promise<PDFDocument | void>; anahtar: string; duz?: boolean }) {
  const b = useBaglam();
  const tuval = useRef<HTMLCanvasElement>(null);
  const [hata, setHata] = useState<string | null>(null);
  const parca = useRef<{ iz: string; veri: Promise<Uint8Array> } | null>(null);
  const son = useRef(yap);
  son.current = yap;
  const iz = `${sayfalar}`;
  useEffect(() => {
    let eski = false;
    const z = setTimeout(async () => {
      if (!sayfalar.length) return;
      try {
        if (parca.current?.iz !== iz)
          parca.current = {
            iz,
            veri: b.veri().then((v) =>
              motorda(v, b.dosya.sifre, async (d) => {
                const l = await sayfaListesi(d);
                return d.pages.extract(
                  sayfalar.map((i) => l[i].ref),
                  duz ? { flatten: { usage: 'display' } } : undefined,
                );
              }),
            ),
          };
        const { PDFDocument } = await import('@cantoo/pdf-lib');
        let doc = await PDFDocument.load(await parca.current.veri, { password: b.dosya.sifre, updateMetadata: false });
        doc = (await son.current(doc)) ?? doc;
        const veri = await doc.save({ updateFieldAppearances: false });
        if (eski) return;
        await motorda(veri, undefined, async (d) => {
          const p = (await sayfaListesi(d))[0];
          const yan = p.rotation === 90 || p.rotation === 270;
          const [W, H] = yan ? [p.size.height, p.size.width] : [p.size.width, p.size.height];
          const r = await ciz(d.page(p.ref), { viewport: { kind: 'scale', scale: 420 / Math.max(W, H) }, rotation: p.rotation });
          const c = tuval.current;
          if (eski || !c) return;
          c.width = r.width;
          c.height = r.height;
          c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
          setHata(null);
        });
      } catch (h) {
        console.warn(h);
        if (!eski) setHata(typeof h === 'string' ? h : 'Önizleme çizilemedi.');
      }
    }, 200);
    return () => {
      eski = true;
      clearTimeout(z);
    };
  }, [iz, anahtar]);
  return (
    <figure className="duzen-onizleme">
      <canvas ref={tuval} width={0} height={0} aria-label="Önizleme" />
      {hata && <figcaption className="hata">{hata}</figcaption>}
    </figure>
  );
}
