// Sayfanın içerik akışını okur: motor yazı tipini (kalın, italik), çizgileri ve resim yerlerini vermediği için.
import {
  PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, StandardFontEmbedder, decodePDFRawStream,
  type PDFContext, type PDFObject, type PDFPage,
} from '@cantoo/pdf-lib';

/** Koordinatlar PDF kullanıcı uzayında (y yukarı). */
export type YaziParcasi = { x0: number; y0: number; x1: number; y1: number; boy: number; kalin: boolean; italik: boolean };
export type Cizgi = { x0: number; y0: number; x1: number; y1: number };
/** `duz`: döndürülmeden ve aynalanmadan konmuş. */
export type ResimYeri = { ref: PDFRef; en: number; boy: number; kutu: Cizgi; duz: boolean };
export type Icerik = { yazilar: YaziParcasi[]; cizgiler: Cizgi[]; resimler: ResimYeri[] };

export type Matris = [number, number, number, number, number, number];
export const carp = (a: Matris, b: Matris): Matris => [
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
export const nokta = (m: Matris, x: number, y: number): [number, number] => [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]];

export type Tip = { kalin: boolean; italik: boolean; iki: boolean; en: (kod: number) => number };

/** İçerik akışı; form nesnelerinde `ust` onu çizen `Do` işlecini gösterir. */
export type Akis = { metin: string; kaynak: PDFDict | undefined; ust?: { akis: Akis; bas: number; son: number; form: PDFRawStream } };
/** Bir yazı gösterme işleci (Tj, TJ, ' ya da "): akıştaki yeri ve o andaki yazı durumu. */
export type Gosterim = {
  akis: Akis; bas: number; son: number; op: string; a: Deger[]; parcalar: Deger[];
  /** Yazı uzayından kullanıcı uzayına. */
  m: Matris;
  tip: Tip; font: PDFDict; fontAd: string; boy: number; tc: number; tw: number; th: number; tr: number;
  /** Çevreleyen, `ActualText` taşıyabilen işaretli içerik başlangıçları. */
  isaretler: { bas: number; son: number }[];
};

const sayi = (o: PDFObject | undefined, yoksa = 0) => (o instanceof PDFNumber ? o.asNumber() : yoksa);

/** Gömülmeyen standart yazı tipleri (Helvetica, Times, Courier) genişliklerini dosyaya yazmaz. */
function standartEnler(ad: string, kalin: boolean, italik: boolean) {
  const aile = /helvetica|arial/i.test(ad) ? 'Helvetica' : /times/i.test(ad) ? 'Times' : /courier/i.test(ad) ? 'Courier' : null;
  if (!aile) return null;
  const ek = `${kalin ? 'Bold' : ''}${italik ? (aile === 'Times' ? 'Italic' : 'Oblique') : ''}` || (aile === 'Times' ? 'Roman' : '');
  const f = StandardFontEmbedder.for((ek ? `${aile}-${ek}` : aile) as never);
  const coz = new TextDecoder('windows-1252');
  const l = new Map<number, number>();
  for (let k = 32; k < 256; k++) {
    try {
      l.set(k, f.widthOfTextAtSize(coz.decode(new Uint8Array([k])), 1000));
    } catch {
      /* bu kodda harf yok */
    }
  }
  return l;
}

export function tipOku(ctx: PDFContext, f: PDFDict): Tip {
  const bak = (d: PDFDict, ad: string) => ctx.lookup(d.get(PDFName.of(ad)));
  const iki = String(bak(f, 'Subtype')) === '/Type0';
  const alt = iki ? (ctx.lookup((bak(f, 'DescendantFonts') as PDFArray).get(0)) as PDFDict) : f;
  const tanim = bak(alt, 'FontDescriptor');
  const ad = String(bak(f, 'BaseFont') ?? '');
  const bayrak = tanim instanceof PDFDict ? sayi(bak(tanim, 'Flags')) : 0;
  const kalin =
    /bold|black|heavy|demi|CMBX|SFBX/i.test(ad) || (tanim instanceof PDFDict && (!!(bayrak & 262144) || sayi(bak(tanim, 'FontWeight')) >= 600));
  const italik =
    /italic|oblique|CMTI|CMSL|SFTI|CMMI/i.test(ad) || !!(bayrak & 64) || (tanim instanceof PDFDict && sayi(bak(tanim, 'ItalicAngle')) !== 0);
  const genislik = new Map<number, number>();
  // Type3 yazıda birim, tipin kendi matrisidir; ötekilerde binde birdir.
  const fm = bak(f, 'FontMatrix');
  const birim = fm instanceof PDFArray ? Math.abs(sayi(ctx.lookup(fm.get(0)), 0.001)) * 1000 : 1;
  let varsayilan = 500;
  if (iki) {
    varsayilan = sayi(bak(alt, 'DW'), 1000);
    const w = bak(alt, 'W');
    if (w instanceof PDFArray) {
      for (let i = 0; i + 1 < w.size(); ) {
        const ilk = sayi(ctx.lookup(w.get(i)));
        const sonraki = ctx.lookup(w.get(i + 1));
        if (sonraki instanceof PDFArray) {
          for (let j = 0; j < sonraki.size(); j++) genislik.set(ilk + j, sayi(ctx.lookup(sonraki.get(j))));
          i += 2;
        } else {
          const g = sayi(ctx.lookup(w.get(i + 2)));
          for (let k = ilk; k <= sayi(sonraki) && k < ilk + 65536; k++) genislik.set(k, g);
          i += 3;
        }
      }
    }
  } else {
    const w = bak(f, 'Widths');
    const ilk = sayi(bak(f, 'FirstChar'));
    if (w instanceof PDFArray) for (let j = 0; j < w.size(); j++) genislik.set(ilk + j, sayi(ctx.lookup(w.get(j))) * birim);
    else standartEnler(ad, kalin, italik)?.forEach((g, k) => genislik.set(k, g));
  }
  return { kalin, italik, iki, en: (k) => genislik.get(k) ?? varsayilan };
}

export type Dizgi = { s: number[] };
export type Deger = number | string | Dizgi | Deger[] | null;

const BOSLUK = /[\0\t\n\f\r ]/;
const AYIRAC = /[\0\t\n\f\r ()<>[\]{}/%]/;
const KACIS: Record<string, number> = { n: 10, r: 13, t: 9, b: 8, f: 12 };

/** İçerik akışını (işleç, işlenenler, başı, sonu) dörtlülerine böler. Dizgiler bayt dizisi, adlar '/Ad' olarak gelir. */
function* islecler(s: string): Generator<[string, Deger[], number, number]> {
  let i = 0;
  let bas = -1;
  let yigin: Deger[] = [];
  const diziler: Deger[][] = [];
  const koy = (v: Deger) => yigin.push(v);
  const n = s.length;
  while (i < n) {
    const c = s[i];
    if (BOSLUK.test(c)) {
      i++;
      continue;
    }
    if (c === '%') {
      while (i < n && s[i] !== '\n' && s[i] !== '\r') i++;
      continue;
    }
    if (bas < 0) bas = i;
    if (c === '(') {
      const b: number[] = [];
      let derinlik = 1;
      for (i++; i < n; i++) {
        let k = s[i];
        if (k === '\\') {
          k = s[++i];
          if (k >= '0' && k <= '7') {
            let o = k;
            while (o.length < 3 && s[i + 1] >= '0' && s[i + 1] <= '7') o += s[++i];
            b.push(parseInt(o, 8) & 255);
          } else if (k === '\r') {
            if (s[i + 1] === '\n') i++;
          } else if (k !== '\n') b.push(KACIS[k] ?? k.charCodeAt(0));
          continue;
        }
        if (k === '(') derinlik++;
        else if (k === ')' && --derinlik === 0) break;
        b.push(k.charCodeAt(0));
      }
      i++;
      koy({ s: b });
    } else if (c === '<' && s[i + 1] !== '<') {
      const son = s.indexOf('>', i);
      let h = s.slice(i + 1, son < 0 ? n : son).replace(/\s+/g, '');
      if (h.length % 2) h += '0';
      const b: number[] = [];
      for (let j = 0; j < h.length; j += 2) b.push(parseInt(h.slice(j, j + 2), 16));
      koy({ s: b });
      i = son < 0 ? n : son + 1;
    } else if (c === '<' || c === '>') i += 2; // sözlük sınırları: içindekiler işlenen sayılır, zararı yok
    else if (c === '[') {
      diziler.push(yigin);
      yigin = [];
      i++;
    } else if (c === ']') {
      const d = yigin;
      yigin = diziler.pop() ?? [];
      koy(d);
      i++;
    } else {
      let j = i + 1;
      while (j < n && !AYIRAC.test(s[j])) j++;
      const t = s.slice(i, j);
      i = j;
      if (c === '/') koy(t);
      else if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) koy(+t);
      else if (t === 'true' || t === 'false' || t === 'null') koy(null);
      else if (t === 'ID') {
        // Satır içi resmin ham baytları atlanır.
        const son = /[\0\t\n\f\r ]EI(?=[\0\t\n\f\r ]|$)/g;
        son.lastIndex = i;
        const m = son.exec(s);
        i = m ? m.index + 3 : n;
        yigin = [];
        bas = -1;
      } else {
        yield [t, yigin, bas, i];
        yigin = [];
        bas = -1;
      }
    }
  }
}

const metinYap = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return s;
};

function akisOku(ctx: PDFContext, o: PDFObject | undefined): string {
  const a = ctx.lookup(o);
  if (a instanceof PDFArray) return a.asArray().map((x) => akisOku(ctx, x)).join('\n');
  if (a instanceof PDFRawStream) return metinYap(decodePDFRawStream(a).decode());
  return '';
}

const DUZ = 1.2;

export function icerikOku(sayfa: PDFPage, tipler: Map<PDFDict, Tip> = new Map(), gozle?: (g: Gosterim) => void): Icerik {
  const ctx = sayfa.doc.context;
  const sonuc: Icerik = { yazilar: [], cizgiler: [], resimler: [] };

  const yuru = (akis: Akis, ilk: Matris, derinlik: number) => {
    const { kaynak } = akis;
    const alt = (tur: string, ad: Deger) => {
      const d = kaynak && ctx.lookup(kaynak.get(PDFName.of(tur)));
      return d instanceof PDFDict ? d.get(PDFName.of(String(ad).slice(1))) : undefined;
    };
    let g = { ctm: ilk, tip: undefined as Tip | undefined, font: undefined as PDFDict | undefined, fontAd: '', boy: 1, tc: 0, tw: 0, th: 1, tl: 0, tr: 0 };
    const eski: (typeof g)[] = [];
    let tm: Matris = [1, 0, 0, 1, 0, 0];
    let tlm = tm;
    let yol: Cizgi[] = [];
    let kutular: Cizgi[] = [];
    let bas: [number, number] = [0, 0];
    let simdi = bas;
    let yer: Pick<Gosterim, 'op' | 'a' | 'bas' | 'son'>;
    const isaretler: Gosterim['isaretler'] = [];

    const satirBasi = (x: number, y: number) => (tm = tlm = carp([1, 0, 0, 1, x, y], tlm));
    const goster = (parcalar: Deger[]) => {
      const tip = g.tip;
      if (!tip) return;
      let x = 0;
      for (const p of parcalar) {
        if (typeof p === 'number') x -= (p / 1000) * g.boy * g.th;
        else if (p && typeof p === 'object' && 's' in p) {
          for (let k = 0; k < p.s.length; k += tip.iki ? 2 : 1) {
            const kod = tip.iki ? (p.s[k] << 8) | p.s[k + 1] : p.s[k];
            x += ((tip.en(kod) / 1000) * g.boy + g.tc + (!tip.iki && kod === 32 ? g.tw : 0)) * g.th;
          }
        }
      }
      const m = carp(tm, g.ctm);
      if (g.font) gozle?.({ ...yer, akis, parcalar, m, tip, font: g.font, fontAd: g.fontAd, boy: g.boy, tc: g.tc, tw: g.tw, th: g.th, tr: g.tr, isaretler: [...isaretler] });
      const [ax, ay] = nokta(m, 0, 0);
      const [bx, by] = nokta(m, x, 0);
      sonuc.yazilar.push({ x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by), boy: Math.abs(g.boy) * Math.hypot(m[2], m[3]), kalin: tip.kalin, italik: tip.italik });
      tm = carp([1, 0, 0, 1, x, 0], tm);
    };
    const kenar = (a: [number, number], b: [number, number]) => {
      if (Math.abs(a[0] - b[0]) < DUZ || Math.abs(a[1] - b[1]) < DUZ)
        yol.push({ x0: Math.min(a[0], b[0]), y0: Math.min(a[1], b[1]), x1: Math.max(a[0], b[0]), y1: Math.max(a[1], b[1]) });
    };

    for (const [op, a, opBas, opSon] of islecler(akis.metin)) {
      yer = { op, a, bas: opBas, son: opSon };
      const s = (i: number) => a[i] as number;
      switch (op) {
        case 'q': eski.push({ ...g }); break;
        case 'Q': g = eski.pop() ?? g; break;
        case 'cm': g.ctm = carp(a as Matris, g.ctm); break;
        case 'BT': tm = tlm = [1, 0, 0, 1, 0, 0]; break;
        case 'Tf': {
          const f = ctx.lookup(alt('Font', a[0]));
          g.boy = s(1);
          g.tip = undefined;
          g.font = f instanceof PDFDict ? f : undefined;
          g.fontAd = String(a[0]);
          if (f instanceof PDFDict) {
            try {
              g.tip = tipler.get(f) ?? tipOku(ctx, f);
              tipler.set(f, g.tip);
            } catch {
              g.tip = { kalin: false, italik: false, iki: false, en: () => 500 };
            }
          }
          break;
        }
        case 'Tc': g.tc = s(0); break;
        case 'Tw': g.tw = s(0); break;
        case 'Tz': g.th = s(0) / 100; break;
        case 'Tr': g.tr = s(0); break;
        case 'BMC': case 'BDC': isaretler.push({ bas: opBas, son: opSon }); break;
        case 'EMC': isaretler.pop(); break;
        case 'TL': g.tl = s(0); break;
        case 'Td': satirBasi(s(0), s(1)); break;
        case 'TD': g.tl = -s(1); satirBasi(s(0), s(1)); break;
        case 'Tm': tm = tlm = a.slice(0, 6) as Matris; break;
        case 'T*': satirBasi(0, -g.tl); break;
        case 'Tj': goster(a); break;
        case 'TJ': goster(a[0] as Deger[]); break;
        case "'": satirBasi(0, -g.tl); goster(a); break;
        case '"': g.tw = s(0); g.tc = s(1); satirBasi(0, -g.tl); goster([a[2]]); break;
        case 'm': bas = simdi = nokta(g.ctm, s(0), s(1)); break;
        case 'l': { const p = nokta(g.ctm, s(0), s(1)); kenar(simdi, p); simdi = p; break; }
        case 'h': kenar(simdi, bas); simdi = bas; break;
        case 're': {
          const [x, y, en, boy] = a as number[];
          const p = nokta(g.ctm, x, y);
          const q = nokta(g.ctm, x + en, y + boy);
          kutular.push({ x0: Math.min(p[0], q[0]), y0: Math.min(p[1], q[1]), x1: Math.max(p[0], q[0]), y1: Math.max(p[1], q[1]) });
          break;
        }
        case 'S': case 's': case 'B': case 'B*': case 'b': case 'b*':
          sonuc.cizgiler.push(...yol);
          for (const k of kutular)
            sonuc.cizgiler.push({ ...k, y1: k.y0 }, { ...k, y0: k.y1 }, { ...k, x1: k.x0 }, { ...k, x0: k.x1 });
          yol = []; kutular = []; break;
        case 'f': case 'F': case 'f*':
          // Dolgu yalnız ince şeritse çizgidir (birçok program çizgiyi böyle çizer).
          for (const k of kutular) if (k.x1 - k.x0 < 2 || k.y1 - k.y0 < 2) sonuc.cizgiler.push(k);
          yol = []; kutular = []; break;
        case 'n': yol = []; kutular = []; break;
        case 'Do': {
          const ref = alt('XObject', a[0]);
          const x = ctx.lookup(ref);
          if (!(x instanceof PDFStream)) break;
          const tur = String(x.dict.get(PDFName.of('Subtype')));
          if (tur === '/Image' && ref instanceof PDFRef) {
            const k = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => nokta(g.ctm, u, v));
            const xs = k.map((p) => p[0]);
            const ys = k.map((p) => p[1]);
            sonuc.resimler.push({
              ref,
              duz: g.ctm[0] > 0 && g.ctm[3] > 0 && Math.abs(g.ctm[1]) + Math.abs(g.ctm[2]) < 0.01,
              en: Math.hypot(g.ctm[0], g.ctm[1]),
              boy: Math.hypot(g.ctm[2], g.ctm[3]),
              kutu: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
            });
          } else if (tur === '/Form' && derinlik < 6) {
            const m = ctx.lookup(x.dict.get(PDFName.of('Matrix')));
            const icM = m instanceof PDFArray ? (m.asArray().map((v) => sayi(v)) as Matris) : ([1, 0, 0, 1, 0, 0] as Matris);
            const r = ctx.lookup(x.dict.get(PDFName.of('Resources')));
            yuru({ metin: akisOku(ctx, x), kaynak: r instanceof PDFDict ? r : kaynak, ust: { akis, bas: opBas, son: opSon, form: x as PDFRawStream } }, carp(icM, g.ctm), derinlik + 1);
          }
          break;
        }
      }
    }
  };

  yuru({ metin: akisOku(ctx, sayfa.node.get(PDFName.of('Contents'))), kaynak: sayfa.node.Resources() }, [1, 0, 0, 1, 0, 0], 0);
  return sonuc;
}

/** Resim yalın bir RGB ya da gri JPEG ise ham baytları; değilse (saydam, CMYK, döndürülmüş…) null. */
export function jpegHam(ctx: PDFContext, r: ResimYeri): Uint8Array | null {
  const x = ctx.lookup(r.ref);
  if (!r.duz || !(x instanceof PDFRawStream)) return null;
  const s = x.dict;
  if (['SMask', 'Mask', 'ImageMask', 'Decode', 'DecodeParms'].some((a) => s.has(PDFName.of(a)))) return null;
  if (String(ctx.lookup(s.get(PDFName.of('Filter')))) !== '/DCTDecode') return null;
  const cs = ctx.lookup(s.get(PDFName.of('ColorSpace')));
  if (cs instanceof PDFName) return cs.asString() === '/DeviceRGB' || cs.asString() === '/DeviceGray' ? x.contents : null;
  if (!(cs instanceof PDFArray) || String(cs.get(0)) !== '/ICCBased') return null;
  const icc = ctx.lookup(cs.get(1));
  return icc instanceof PDFStream && sayi(ctx.lookup(icc.dict.get(PDFName.of('N')))) !== 4 ? x.contents : null;
}
