// Gerçek başlık stili, gerçek liste ve gerçek tabloyla Word belgesi.
import type { Blok, Parca } from './yapi';
import { temiz, type Cikan } from './yaz';

/** A4, kenarlar 1 inç: yazı alanının genişliği (twip). */
const ALAN = 9026;

export async function word(bloklar: Blok[], ad: string): Promise<Cikan[]> {
  const d = await import('docx');
  const basliklar = [d.HeadingLevel.HEADING_1, d.HeadingLevel.HEADING_2, d.HeadingLevel.HEADING_3];
  const yazi = (parcalar: Parca[]) => parcalar.map((p) => new d.TextRun({ text: temiz(p.m), bold: p.k || undefined, italics: p.i || undefined }));
  const sayac = { sayi: 0, harf: 0 };

  const cocuklar = bloklar.map((b) => {
    if (b.tur === 'baslik') return new d.Paragraph({ heading: basliklar[b.duzey - 1], children: yazi(b.parcalar) });
    if (b.tur === 'paragraf') return new d.Paragraph({ children: yazi(b.parcalar) });
    if (b.tur === 'madde') {
      if (!b.sirali) return new d.Paragraph({ children: yazi(b.parcalar), numbering: { reference: 'madde', level: b.duzey } });
      const tur = /^\d+$/.test(b.isaret) ? 'sayi' : 'harf';
      // 1 ya da a ile başlayan madde yeni bir listedir; diğerleri öncekinin devamı.
      if (b.isaret === '1' || b.isaret.toLowerCase() === 'a' || !sayac[tur]) sayac[tur]++;
      return new d.Paragraph({ children: yazi(b.parcalar), numbering: { reference: tur, level: b.duzey, instance: sayac[tur] } });
    }
    if (b.tur === 'resim') {
      const oran = Math.min(1, 600 / ((b.en * 96) / 72));
      return new d.Paragraph({
        children: [new d.ImageRun({ type: b.uzanti, data: b.veri, transformation: { width: ((b.en * 96) / 72) * oran, height: ((b.boy * 96) / 72) * oran } })],
      });
    }
    const agirlik = b.satirlar[0].map((_, k) => Math.min(40, Math.max(6, ...b.satirlar.map((s) => s[k].length))));
    const toplam = agirlik.reduce((a, c) => a + c, 0);
    const genislik = agirlik.map((a) => Math.floor((ALAN * a) / toplam));
    return new d.Table({
      width: { size: ALAN, type: d.WidthType.DXA },
      columnWidths: genislik,
      rows: b.satirlar.map(
        (satir, y) =>
          new d.TableRow({
            tableHeader: y === 0,
            children: satir.map(
              (h, x) =>
                new d.TableCell({
                  width: { size: genislik[x], type: d.WidthType.DXA },
                  margins: { left: 100, right: 100, top: 30, bottom: 30 },
                  children: [new d.Paragraph({ spacing: { after: 0 }, children: [new d.TextRun({ text: temiz(h), bold: y === 0 || undefined })] })],
                }),
            ),
          }),
      ),
    });
  });

  const duzeyler = (bicim: (typeof d.LevelFormat)[keyof typeof d.LevelFormat], metin: (i: number) => string) =>
    [0, 1, 2].map((i) => ({
      level: i,
      format: bicim,
      text: metin(i),
      alignment: d.AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 720 * (i + 1), hanging: 360 } } },
    }));
  const baslik = (size: number) => ({ run: { font: 'Calibri', size, bold: true, color: '000000' }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } });

  const belge = new d.Document({
    title: ad,
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 22, language: { value: 'tr-TR' } }, paragraph: { spacing: { after: 120, line: 264, lineRule: 'auto' } } },
        heading1: baslik(32),
        heading2: baslik(28),
        heading3: baslik(24),
      },
    },
    numbering: {
      config: [
        { reference: 'madde', levels: duzeyler(d.LevelFormat.BULLET, (i) => ['•', '◦', '▪'][i]) },
        { reference: 'sayi', levels: duzeyler(d.LevelFormat.DECIMAL, (i) => `%${i + 1}.`) },
        { reference: 'harf', levels: duzeyler(d.LevelFormat.LOWER_LETTER, (i) => `%${i + 1})`) },
      ],
    },
    sections: [{ children: cocuklar }],
  });
  return [{ ad: `${ad}.docx`, veri: new Uint8Array(await (await d.Packer.toBlob(belge)).arrayBuffer()) }];
}
