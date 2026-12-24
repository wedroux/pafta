// Karartılmış dosyanın içerik dışında kalan her yeri: üst veri, ekler, dizeler ve artık nesneler.
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from '@cantoo/pdf-lib';
import { duz } from './belge';

const N = (s: string) => PDFName.of(s);

export function akisMetni(o: PDFObject | undefined): string {
  if (!(o instanceof PDFRawStream) || o.dict.get(N('Subtype')) === N('Image')) return '';
  const b = decodePDFRawStream(o).decode();
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return s;
}

const sozluk = (o: PDFObject | undefined) => (o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : undefined);

const icerikler = (doc: PDFDocument, o: PDFObject | undefined): string => {
  const x = o instanceof PDFRef ? doc.context.lookup(o) : o;
  if (x instanceof PDFArray) return x.asArray().map((a) => icerikler(doc, a)).join('\n');
  return akisMetni(x);
};

/** Sayfanın içerik akışları ve çizdiği formlar (iç içe olanlar dahil), kaynak sözlükleriyle. */
export function sayfaIcerigi(doc: PDFDocument, sira: number) {
  const sayfa = doc.getPages()[sira].node;
  const l: { metin: string; kaynak?: PDFDict }[] = [];
  const gorulen = new Set<PDFObject>();
  const gez = (metin: string, kaynak: PDFDict | undefined) => {
    l.push({ metin, kaynak });
    const x = kaynak?.lookupMaybe(N('XObject'), PDFDict);
    for (const [, v] of x?.entries() ?? []) {
      const o = v instanceof PDFRef ? doc.context.lookup(v) : v;
      if (!(o instanceof PDFRawStream) || gorulen.has(o) || o.dict.get(N('Subtype')) !== N('Form')) continue;
      gorulen.add(o);
      gez(akisMetni(o), o.dict.lookupMaybe(N('Resources'), PDFDict) ?? kaynak);
    }
  };
  gez(icerikler(doc, sayfa.get(N('Contents'))), sayfa.Resources());
  return l;
}

const onalti = (b: number[]) => b.map((x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Motorun içine giremediği yapılar (desen, yumuşak maske grubu, Type3 yazı) ya da sayfanın akışlarında
 * hâlâ duran bir sözcük varsa sayfanın temiz olduğu kanıtlanamaz.
 */
export function supheli(doc: PDFDocument, sira: number, terimler: string[]): boolean {
  const aranan = terimler.flatMap((t) => {
    const k = [...t].map((c) => c.charCodeAt(0));
    const iki = onalti(k.flatMap((c) => [c >> 8, c & 255]));
    return [duz(t), iki, ...(k.every((c) => c < 256) ? [onalti(k)] : [])];
  });
  return sayfaIcerigi(doc, sira).some(({ metin, kaynak }) => {
    if (kaynak?.lookupMaybe(N('Pattern'), PDFDict)?.keys().length) return true;
    const gs = kaynak?.lookupMaybe(N('ExtGState'), PDFDict);
    if (gs?.values().some((v) => sozluk(doc.context.lookup(v))?.lookup(N('SMask')) instanceof PDFDict)) return true;
    const yazi = kaynak?.lookupMaybe(N('Font'), PDFDict);
    if (yazi?.values().some((v) => sozluk(doc.context.lookup(v))?.get(N('Subtype')) === N('Type3'))) return true;
    const d = duz(metin);
    return aranan.some((a) => d.includes(a));
  });
}

/**
 * Hiçbir içeriğin çizmediği XObject girdilerini siler. Ortak kaynak sözlüğünde karartılan resmin
 * eski hâli, hiçbir sayfa çizmese de sözlükte kaldığı için dosyada yaşardı.
 */
export function kullanilmayanlariAt(doc: PDFDocument) {
  const kullanim = new Map<PDFDict, Set<string>>();
  const gorulen = new Set<string>();
  const kimlik = new Map<object, number>();
  const no = (o: object) => kimlik.get(o) ?? (kimlik.set(o, kimlik.size), kimlik.size - 1);
  const gez = (metin: string, kaynak: PDFDict | undefined) => {
    const x = kaynak?.lookupMaybe(N('XObject'), PDFDict);
    if (!x) return;
    const k = kullanim.get(x) ?? new Set<string>();
    kullanim.set(x, k);
    for (const m of metin.matchAll(/\/([^\s/[\]<>()]+)\s+Do(?![^\s/[\]<>()])/g)) {
      const ad = m[1].replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
      k.add(ad);
      const o = x.lookup(N(ad));
      if (o instanceof PDFRawStream && o.dict.get(N('Subtype')) === N('Form')) {
        const alt = o.dict.lookupMaybe(N('Resources'), PDFDict) ?? kaynak;
        const iz = `${no(o)}:${alt ? no(alt) : ''}`;
        if (!gorulen.has(iz)) {
          gorulen.add(iz);
          gez(akisMetni(o), alt);
        }
      }
    }
  };
  for (const p of doc.getPages()) gez(icerikler(doc, p.node.get(N('Contents'))), p.node.Resources());
  // Desenler, işaret görünümleri ve Type3 harfleri de kendi kaynaklarıyla çizer.
  for (const [, o] of doc.context.enumerateIndirectObjects()) {
    const d = sozluk(o);
    if (!d) continue;
    const harfler = d.lookupMaybe(N('CharProcs'), PDFDict);
    if (o instanceof PDFRawStream && d.get(N('Subtype')) !== N('Image') && d.lookup(N('Resources'))) gez(akisMetni(o), d.lookupMaybe(N('Resources'), PDFDict));
    if (harfler) for (const v of harfler.values()) gez(akisMetni(doc.context.lookup(v)), d.lookupMaybe(N('Resources'), PDFDict));
  }
  for (const [x, k] of kullanim) for (const ad of x.keys()) if (!k.has(ad.decodeText())) x.delete(ad);
}

/** Hiçbir yerden ulaşılmayan nesneleri siler: değiştirilen içeriğin eski hâli dosyada kalmasın. */
export function artiklariAt(doc: PDFDocument) {
  const canli = new Set<PDFRef>();
  const sira: PDFObject[] = [doc.context.trailerInfo.Root!, ...(doc.context.trailerInfo.Info ? [doc.context.trailerInfo.Info] : [])];
  while (sira.length) {
    let o = sira.pop()!;
    if (o instanceof PDFRef) {
      if (canli.has(o)) continue;
      canli.add(o);
      o = doc.context.lookup(o)!;
    }
    if (o instanceof PDFArray) sira.push(...o.asArray());
    else {
      const d = sozluk(o);
      if (d) sira.push(...d.values());
    }
  }
  for (const [r] of doc.context.enumerateIndirectObjects()) if (!canli.has(r)) doc.context.delete(r);
}

export function temizle(doc: PDFDocument, terimler: string[]) {
  const c = doc.context;
  const aranan = terimler.map(duz);
  const geciyor = (s: PDFString | PDFHexString) => {
    let m: string;
    try {
      m = duz(s.decodeText());
    } catch {
      return false;
    }
    return aranan.some((a) => m.includes(a));
  };
  /** Sözcüğü taşıyan dizeyi boşaltır; iç içe dizi ve sözlüklere de bakar. */
  const sil = (o: PDFObject) => {
    if (o instanceof PDFArray)
      o.asArray().forEach((v, i) => {
        if (v instanceof PDFString || v instanceof PDFHexString) geciyor(v) && o.set(i, PDFString.of(''));
        else sil(v);
      });
    const d = sozluk(o);
    for (const [k, v] of d?.entries() ?? []) {
      if (v instanceof PDFString || v instanceof PDFHexString) geciyor(v) && d!.set(k, k === N('Title') ? PDFHexString.fromText('Karartıldı') : PDFString.of(''));
      else sil(v);
    }
  };

  c.trailerInfo.Info = undefined;
  c.trailerInfo.Encrypt = undefined;
  const k = doc.catalog;
  for (const a of ['StructTreeRoot', 'MarkInfo', 'SpiderInfo', 'OpenAction', 'AF', 'Collection', 'Threads', 'URI', 'Perms']) k.delete(N(a));
  const adlar = k.lookupMaybe(N('Names'), PDFDict);
  for (const a of ['EmbeddedFiles', 'JavaScript', 'AlternatePresentations', 'Renditions']) adlar?.delete(N(a));
  k.lookupMaybe(N('AcroForm'), PDFDict)?.delete(N('XFA'));
  for (const p of doc.getPages()) {
    const n = p.node.Annots();
    for (let i = (n?.size() ?? 0) - 1; i >= 0; i--) if (n!.lookupMaybe(i, PDFDict)?.get(N('Subtype')) === N('FileAttachment')) n!.remove(i);
  }
  for (const [, o] of c.enumerateIndirectObjects()) {
    const d = sozluk(o);
    if (d) for (const a of ['Metadata', 'PieceInfo', 'Thumb', 'StructParents', 'StructParent', 'AA', 'Alternates', 'OPI', 'AF']) d.delete(N(a));
  }
  kullanilmayanlariAt(doc);
  artiklariAt(doc);
  for (const [, o] of c.enumerateIndirectObjects()) sil(o);
}

/** Sayfanın içeriğini tek bir resimle değiştirir; eski içerik, işaretler ve form alanları gider. */
export async function sayfayiResimle(doc: PDFDocument, sira: number, jpeg: Uint8Array, kutu: { left: number; bottom: number; right: number; top: number }) {
  const s = doc.getPages()[sira];
  const notlar = new Set<PDFObject>(s.node.Annots()?.asArray() ?? []);
  const alanlar = doc.catalog.lookupMaybe(N('AcroForm'), PDFDict)?.lookupMaybe(N('Fields'), PDFArray);
  // Bütün parçaları bu sayfada olan alan, değeriyle birlikte formdan düşer.
  const bitti = (r: PDFObject): boolean => {
    if (notlar.has(r)) return true;
    const cocuk = doc.context.lookupMaybe(r, PDFDict)?.lookupMaybe(N('Kids'), PDFArray);
    if (!cocuk) return false;
    for (let i = cocuk.size() - 1; i >= 0; i--) if (bitti(cocuk.get(i))) cocuk.remove(i);
    return cocuk.size() === 0;
  };
  for (let i = (alanlar?.size() ?? 0) - 1; i >= 0; i--) if (bitti(alanlar!.get(i))) alanlar!.remove(i);
  for (const a of ['Contents', 'Annots', 'Group', 'BleedBox', 'TrimBox', 'ArtBox', 'UserUnit', 'Thumb']) s.node.delete(N(a));
  s.node.set(N('Resources'), doc.context.obj({}));
  const { left, bottom, right, top } = kutu;
  s.setMediaBox(left, bottom, right - left, top - bottom);
  s.setCropBox(left, bottom, right - left, top - bottom);
  s.drawImage(await doc.embedJpg(jpeg), { x: left, y: bottom, width: right - left, height: top - bottom });
}
