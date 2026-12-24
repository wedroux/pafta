// PDF'teki yazı tipinde olmayan harfler için: bilgisayardaki aynı ya da en yakın yazı tipi, yalnız gereken harfleriyle.
import { invoke, isTauri } from '@tauri-apps/api/core';
import { PDFName, PDFNumber, type PDFArray, type PDFDocument, type PDFFont } from '@cantoo/pdf-lib';
import type { Tipi, YedekAl } from './satir';

/** Aile: [ad deseni, düz, kalın, italik, kalın italik] (Windows yazı tipi dosyaları). */
const AILELER: [RegExp, string, string, string, string][] = [
  [/calibri|carlito/i, 'calibri', 'calibrib', 'calibrii', 'calibriz'],
  [/cambria|caladea/i, 'cambria.ttc', 'cambriab', 'cambriai', 'cambriaz'],
  [/georgia/i, 'georgia', 'georgiab', 'georgiai', 'georgiaz'],
  [/verdana/i, 'verdana', 'verdanab', 'verdanai', 'verdanaz'],
  [/tahoma/i, 'tahoma', 'tahomabd', 'tahoma', 'tahomabd'],
  [/segoeui/i, 'segoeui', 'segoeuib', 'segoeuii', 'segoeuiz'],
  [/trebuchet/i, 'trebuc', 'trebucbd', 'trebucit', 'trebucbi'],
  [/consola/i, 'consola', 'consolab', 'consolai', 'consolaz'],
  [/palatino|palladio|pagella/i, 'pala', 'palab', 'palai', 'palabi'],
  [/courier|mono|cmtt|lmtt|sftt/i, 'cour', 'courbd', 'couri', 'courbi'],
  [/arial|helvetica|liberationsans|nimbussans|sans|roboto|inter|lato/i, 'arial', 'arialbd', 'ariali', 'arialbi'],
  [/times|roman|serif|garamond|minion|book|^(\w+\+)?(cm|lm|sf)[a-z]+\d/i, 'times', 'timesbd', 'timesi', 'timesbi'],
];

export function dosyaSec(t: Pick<Tipi, 'ad' | 'kalin' | 'italik'>, serif: boolean) {
  const a = AILELER.find(([d]) => d.test(t.ad)) ?? AILELER.find(([, d]) => d === (serif ? 'times' : 'arial'))!;
  const ad = a[1 + (t.kalin ? 1 : 0) + (t.italik ? 2 : 0)] as string;
  return ad.includes('.') ? ad : `${ad}.ttf`;
}

type Kaynak = { veri: Uint8Array; tip: FontkitTipi };
type FontkitTipi = { glyphForCodePoint: (k: number) => { id: number }; hasGlyphForCodePoint: (k: number) => boolean };
const bellek = new Map<string, Promise<Kaynak>>();

const oku = async (yol: string) => new Uint8Array(await (await fetch(yol)).arrayBuffer());
async function getir(dosya: string, kalin: boolean): Promise<Kaynak> {
  const fontkit = (await import('@pdf-lib/fontkit')).default as unknown as { create: (v: Uint8Array) => FontkitTipi & { fonts?: FontkitTipi[] } };
  const yap = (veri: Uint8Array): Kaynak => {
    const f = fontkit.create(veri);
    return { veri, tip: f.fonts?.[0] ?? f };
  };
  if (isTauri())
    try {
      const veri = new Uint8Array(await invoke<ArrayBuffer>('yazi_tipi', { dosya }));
      if (gomulebilir(veri)) return yap(veri);
    } catch (h) {
      console.warn('yazı tipi okunamadı', dosya, h);
    }
  return yap(await oku(`/yazi/LiberationSans-${kalin ? 'Bold' : 'Regular'}.ttf`));
}

/** Dosyadaki tabloların yeri; koleksiyonda (.ttc) ilk yazı tipi. */
function tablolar(v: Uint8Array) {
  const d = new DataView(v.buffer, v.byteOffset, v.byteLength);
  const bas = d.getUint32(0) === 0x74746366 ? d.getUint32(12) : 0;
  const l = new Map<string, Uint8Array>();
  for (let i = 0; i < d.getUint16(bas + 4); i++) {
    const k = bas + 12 + i * 16;
    l.set(String.fromCharCode(...v.subarray(k, k + 4)), v.subarray(d.getUint32(k + 8), d.getUint32(k + 8) + d.getUint32(k + 12)));
  }
  return l;
}
const bak = (v: Uint8Array) => new DataView(v.buffer, v.byteOffset, v.byteLength);

/** Yapımcısı gömmeyi yasakladıysa kullanılmaz. */
const gomulebilir = (v: Uint8Array) => {
  const os2 = tablolar(v).get('OS/2');
  return !os2 || (bak(os2).getUint16(8) & 0xf) !== 2;
};

/** Yalnız istenen harfleri taşıyan küçük bir TrueType dosyası. pdf-lib'in kendi alt kümelemesi bu dosyalarda çöküyor. */
export function altKume({ veri, tip }: Kaynak, harfler: string[]): Uint8Array {
  const t = tablolar(veri);
  const al = (ad: string) => {
    const x = t.get(ad);
    if (!x) throw `Yazı tipinde ${ad} yok.`;
    return x;
  };
  const uzun = bak(al('head')).getInt16(50) === 1;
  const loca = bak(al('loca'));
  const glyf = al('glyf');
  const yer = (g: number) => (uzun ? loca.getUint32(g * 4) : loca.getUint16(g * 2) * 2);
  const kodlar = [...new Set(harfler.map((h) => h.codePointAt(0)!))].filter((k) => tip.hasGlyphForCodePoint(k)).sort((a, b) => a - b);
  // Yeni sıra: 0 boş harf, sonra kullanılanlar, sonra bileşiklerin (ş = s + çengel) parçaları.
  const yeni = new Map<number, number>([[0, 0]]);
  const no = (g: number) => yeni.get(g) ?? (yeni.set(g, yeni.size), yeni.size - 1);
  const esleme = kodlar.map((k) => [k, no(tip.glyphForCodePoint(k).id)]);
  const parcalar: Uint8Array[] = [];
  for (const [g] of yeni) {
    const p = glyf.slice(yer(g), yer(g + 1));
    if (p.length && bak(p).getInt16(0) < 0) {
      const d = bak(p);
      for (let i = 10, bayrak = 0x20; bayrak & 0x20; ) {
        bayrak = d.getUint16(i);
        d.setUint16(i + 2, no(d.getUint16(i + 2)));
        i += 4 + (bayrak & 1 ? 4 : 2) + (bayrak & 8 ? 2 : bayrak & 0x40 ? 4 : bayrak & 0x80 ? 8 : 0);
      }
    }
    parcalar.push(p);
  }
  const n = yeni.size;
  const hhea = al('hhea').slice();
  const metrik = bak(hhea).getUint16(34);
  const hmtx = bak(al('hmtx'));
  const yHmtx = new DataView(new ArrayBuffer(n * 4));
  for (const [g, i] of yeni) {
    yHmtx.setUint16(i * 4, hmtx.getUint16(Math.min(g, metrik - 1) * 4));
    yHmtx.setInt16(i * 4 + 2, g < metrik ? hmtx.getInt16(g * 4 + 2) : hmtx.getInt16(metrik * 4 + (g - metrik) * 2));
  }
  bak(hhea).setUint16(34, n);
  const maxp = al('maxp').slice();
  bak(maxp).setUint16(4, n);
  const yLoca = new DataView(new ArrayBuffer((n + 1) * 4));
  let boy = 0;
  parcalar.forEach((p, i) => {
    boy += (p.length + 3) & ~3;
    yLoca.setUint32((i + 1) * 4, boy);
  });
  const yGlyf = new Uint8Array(boy);
  parcalar.forEach((p, i) => yGlyf.set(p, yLoca.getUint32(i * 4)));
  const head = al('head').slice();
  bak(head).setUint32(8, 0);
  bak(head).setInt16(50, 1);
  const cmap = new DataView(new ArrayBuffer(12 + 16 + esleme.length * 12));
  cmap.setUint16(2, 1);
  cmap.setUint16(4, 3);
  cmap.setUint16(6, 10);
  cmap.setUint32(8, 12);
  cmap.setUint16(12, 12);
  cmap.setUint32(16, 16 + esleme.length * 12);
  cmap.setUint32(24, esleme.length);
  esleme.forEach(([k, g], i) => [k, k, g].forEach((x, j) => cmap.setUint32(28 + i * 12 + j * 4, x)));
  const post = al('post').slice(0, 32);
  bak(post).setUint32(0, 0x30000);
  const bayt = (d: DataView) => new Uint8Array(d.buffer as ArrayBuffer);
  const l: [string, Uint8Array][] = [['cmap', bayt(cmap)], ['glyf', yGlyf], ['head', head], ['hhea', hhea], ['hmtx', bayt(yHmtx)], ['loca', bayt(yLoca)], ['maxp', maxp], ['post', post]];
  for (const ad of ['OS/2', 'cvt ', 'fpgm', 'name', 'prep']) if (t.has(ad)) l.push([ad, t.get(ad)!]);
  l.sort(([a], [b]) => (a < b ? -1 : 1));

  const toplam = (v: Uint8Array) => {
    let s = 0;
    for (let i = 0; i < v.length; i += 4) s = (s + ((v[i] << 24) | ((v[i + 1] ?? 0) << 16) | ((v[i + 2] ?? 0) << 8) | (v[i + 3] ?? 0))) >>> 0;
    return s;
  };
  const cikti = new Uint8Array(l.reduce((s, [, v]) => s + ((v.length + 3) & ~3), 12 + l.length * 16));
  const d = bak(cikti);
  const us = 31 - Math.clz32(l.length);
  d.setUint32(0, 0x10000);
  [l.length, 16 << us, us, l.length * 16 - (16 << us)].forEach((x, i) => d.setUint16(4 + i * 2, x));
  let k = 12 + l.length * 16;
  let headYeri = 0;
  l.forEach(([ad, v], i) => {
    const s = 12 + i * 16;
    for (let j = 0; j < 4; j++) cikti[s + j] = ad.charCodeAt(j);
    d.setUint32(s + 4, toplam(v));
    d.setUint32(s + 8, k);
    d.setUint32(s + 12, v.length);
    cikti.set(v, k);
    if (ad === 'head') headYeri = k;
    k += (v.length + 3) & ~3;
  });
  d.setUint32(headYeri + 8, (0xb1b0afba - toplam(cikti)) >>> 0);
  return cikti;
}

/** `harfler`: belgeye girebilecek bütün yeni harfler. Yazı tipi, gerçekten kullanılınca gömülür. */
export async function yedekHazirla(doc: PDFDocument, tipler: Tipi[], harfler: string): Promise<YedekAl> {
  const l = [...new Set(harfler)].filter((h) => h !== ' ');
  if (!l.length) return () => { throw 'Yazı tipi hazır değil.'; };
  doc.registerFontkit((await import('@pdf-lib/fontkit')).default);
  const hazir = new Map<string, { font: PDFFont; var: (h: string) => boolean }>();
  const secim = new Map<string, string>();
  for (const t of tipler) {
    const dosya = dosyaSec(t, serifMi(t));
    secim.set(t.ad, dosya);
    if (hazir.has(dosya)) continue;
    if (!bellek.has(dosya)) bellek.set(dosya, getir(dosya, t.kalin));
    const k = await bellek.get(dosya)!;
    hazir.set(dosya, { font: await doc.embedFont(altKume(k, l), { subset: false }), var: (h) => k.tip.hasGlyphForCodePoint(h.codePointAt(0)!) });
  }
  return (t) => hazir.get(secim.get(t.ad)!)!;
}

function serifMi(t: Tipi) {
  const { context } = t.font;
  const al = (d: unknown, ad: string) => (d as Tipi['font'] | undefined)?.get?.(PDFName.of(ad));
  let f: unknown = t.font;
  if (t.iki) f = context.lookup((context.lookup(t.font.get(PDFName.of('DescendantFonts'))) as PDFArray).get(0));
  const bayrak = context.lookup(al(context.lookup(al(f, 'FontDescriptor') as never), 'Flags') as never);
  return bayrak instanceof PDFNumber ? !!(bayrak.asNumber() & 2) : false;
}
