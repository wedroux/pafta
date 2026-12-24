import { usePageEdit } from '@embedpdf/react/page-edit';
import { usePageList } from '@embedpdf/react/runtime';
import { useStage } from '@embedpdf/react/stage';
import { dosyalarSec } from '../../dosya';
import type { Baglam } from '../../modul';
import { birlestir } from './birlestir';

/** pdf-lib yalnız parolalı belgede gerekir: motorun ayıkladığı kopya parolasız çıkar, aynı parola geri konur. */
export async function koru(veri: Uint8Array, sifre?: string) {
  if (!sifre) return veri;
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const { pdfLibYaz } = await import('../../ortak/pdflib');
  return pdfLibYaz(await PDFDocument.load(veri, { updateMetadata: false }), sifre);
}

/**
 * Panelin ve Araçlar menüsünün ortak işleri. Hepsi seçili sayfalara, seçim yoksa bulunulan sayfaya uygulanır;
 * belgede yapılanların her biri tek geri alma adımıdır.
 */
export function useIslemler() {
  const pe = usePageEdit();
  const sayfalar = usePageList();
  const sahne = useStage();

  /** Belge sırasıyla. */
  const hedefler = (b: Baglam) => {
    const secili = new Set(pe.getSelected().map((r) => r.objectNumber));
    const l = secili.size ? sayfalar.filter((s) => secili.has(s.ref.objectNumber)) : [sayfalar[b.sayfa - 1]];
    return l.filter(Boolean);
  };

  async function calistir(b: Baglam, is: () => Promise<unknown>) {
    try {
      await is();
    } catch (h) {
      console.warn(h);
      const izin = (h as { code?: string })?.code === 'permission-denied';
      b.bildir(typeof h === 'string' ? h : izin ? 'Bu belge sayfa düzenlemeye izin vermiyor.' : 'Olmadı. Belge olduğu gibi duruyor.');
    }
  }

  /** `k`: sayfaların, şimdiki sırada önüne konacağı yer (0 başa, toplam sona). */
  const tasi = (b: Baglam, k: number) =>
    calistir(b, async () => {
      const tasinan = hedefler(b);
      const kume = new Set(tasinan.map((s) => s.ref.objectNumber));
      const kalan = sayfalar.filter((s) => !kume.has(s.ref.objectNumber));
      const once = sayfalar.slice(k).find((s) => !kume.has(s.ref.objectNumber));
      const yeni = [...kalan];
      yeni.splice(once ? kalan.indexOf(once) : kalan.length, 0, ...tasinan);
      // Sıra değişmiyorsa geçmişe boş adım düşmesin.
      if (yeni.every((s, i) => s === sayfalar[i])) return;
      await pe.reorder(tasinan.map((s) => s.ref), once ? { before: once.ref } : 'end');
    });

  return {
    hedefler,
    tasi,
    dondur: (b: Baglam, aci: 90 | -90) => calistir(b, () => pe.rotateBy(hedefler(b).map((s) => s.ref), aci)),
    cogalt: (b: Baglam) =>
      calistir(b, async () => {
        const { pages } = await pe.duplicate(hedefler(b).map((s) => s.ref));
        pe.select(pages);
      }),
    sil: (b: Baglam) =>
      calistir(b, async () => {
        const l = hedefler(b);
        if (l.length >= sayfalar.length) throw 'Belgede en az bir sayfa kalmalı, son sayfa silinemez.';
        pe.select([]);
        await pe.delete(l.map((s) => s.ref));
        b.bildir(`${l.length === 1 ? `${l[0].index + 1}. sayfa` : `${l.length} sayfa`} silindi. Geri almak için Ctrl Z.`);
      }),
    bosEkle: (b: Baglam) =>
      calistir(b, async () => {
        const son = hedefler(b).at(-1)!;
        const { width, height } = son.size;
        // Döndürülmüş komşunun yanına, ekranda onunla aynı duran boş sayfa.
        const size = son.rotation % 180 ? { width: height, height: width } : { width, height };
        const { pages } = await pe.insertBlank({ position: { after: son.ref }, size });
        pe.select(pages);
        sahne.goToPage(son.index + 1, { behavior: 'instant' });
      }),
    dosyadanEkle: (b: Baglam) =>
      calistir(b, async () => {
        const son = hedefler(b).at(-1)!;
        const secilen = await dosyalarSec('ikisi');
        if (!secilen.length) return;
        const veri = await birlestir(secilen);
        const { pages } = await pe.insertFromBytes(veri, { position: { after: son.ref } });
        pe.select(pages);
        sahne.goToPage(son.index + 1, { behavior: 'instant' });
        b.bildir(`${pages.length} sayfa eklendi.`);
      }),
    ayikla: (b: Baglam) =>
      calistir(b, async () => {
        const veri = await pe.extract(hedefler(b).map((s) => s.ref));
        b.yeniBelge(`${b.ad} ayıklanan`, await koru(veri, b.dosya.sifre), b.dosya.sifre);
      }),
  };
}
