import { PDFDocument, type PDFFont } from '@cantoo/pdf-lib';
import type { Baglam } from '../modul';

/**
 * PDF'i pdf-lib ile açar. pdf-lib parolayı çözerken belge bilgisinin (başlık, yazar) bağını düşürüyor: bilgi kayboluyor,
 * eski ad da sahipsiz bir nesne olarak dosyada kalıyor. Bağ, çözülmemiş hâlinden okunup geri konur.
 */
export async function pdfLibYukle(veri: Uint8Array | ArrayBuffer, sifre: string | undefined) {
  const doc = await PDFDocument.load(veri, { password: sifre, updateMetadata: false });
  if (sifre !== undefined && !doc.context.trailerInfo.Info) {
    const ham = await PDFDocument.load(veri, { ignoreEncryption: true, updateMetadata: false });
    doc.context.trailerInfo.Info = ham.context.trailerInfo.Info;
  }
  return doc;
}

/** Belgenin güncel hâlini açar; parolalıysa açılırken girilen parolayı kullanır. */
export const pdfLibAc = async (b: Pick<Baglam, 'veri' | 'dosya'>) => pdfLibYukle(await b.veri(), b.dosya.sifre);

/** Parolayı bilen her şeyi yapabilsin; yazılmazsa pdf-lib bütün izinleri kapatır. */
export const TUM_IZINLER = {
  printing: 'highResolution',
  modifying: true,
  copying: true,
  annotating: true,
  fillingForms: true,
  contentAccessibility: true,
  documentAssembly: true,
} as const;

/** Yazar; kaynak parolalıysa sonuç da aynı parolayla korunur. Parolayı kaldıran araç `sifre: undefined` verir. */
export async function pdfLibYaz(doc: PDFDocument, sifre: string | undefined) {
  if (sifre) doc.encrypt({ userPassword: sifre, ownerPassword: sifre, permissions: TUM_IZINLER });
  return doc.save();
}

/** Türkçe harfleri tam olan gömülü yazı (Liberation Sans). Alt kümeleme bu dosyalarda kaydederken çöküyor; yazı bütün gömülür, yaklaşık 90 KB. */
export async function yaziGom(doc: PDFDocument, kalin = false): Promise<PDFFont> {
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  doc.registerFontkit(fontkit);
  const veri = await fetch(`/yazi/LiberationSans-${kalin ? 'Bold' : 'Regular'}.ttf`).then((r) => r.arrayBuffer());
  return doc.embedFont(veri, { subset: false });
}
