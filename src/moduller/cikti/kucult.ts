// Dosyayı küçültür: büyük resimleri göründükleri boya göre yeniden örnekler, sıkıştırılmamış akışları sıkıştırır,
// kullanılmayan nesneleri atar. Yazılara dokunulmaz; emin olunamayan resim olduğu gibi kalır.
import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, type PDFContext, type PDFDocument, type PDFObject } from '@cantoo/pdf-lib';
import { unzlibSync, zlibSync } from 'fflate';
import { icerikOku } from './icerik';
import type { Ilerle } from './yapi';

export const DUZEYLER = { hafif: { dpi: 200, kalite: 0.82 }, orta: { dpi: 150, kalite: 0.72 }, guclu: { dpi: 96, kalite: 0.55 } };
export type Duzey = keyof typeof DUZEYLER;

const al = (ctx: PDFContext, d: PDFDict, ad: string) => ctx.lookup(d.get(PDFName.of(ad)));
const sayi = (o: PDFObject | undefined) => (o instanceof PDFNumber ? o.asNumber() : 0);

/** Kanalları bilinen renk uzayları; diğerlerine (CMYK, Indexed, Lab…) dokunulmaz. */
function kanal(ctx: PDFContext, cs: PDFObject | undefined): number {
  if (cs instanceof PDFName) return { '/DeviceRGB': 3, '/DeviceGray': 1 }[cs.asString()] ?? 0;
  if (!(cs instanceof PDFArray)) return 0;
  const tur = String(cs.get(0));
  if (tur === '/CalRGB') return 3;
  if (tur === '/CalGray') return 1;
  if (tur !== '/ICCBased') return 0;
  const icc = ctx.lookup(cs.get(1));
  const n = icc instanceof PDFStream ? sayi(al(ctx, icc.dict, 'N')) : 0;
  return n === 1 || n === 3 ? n : 0;
}

/** PNG öngörücüsünü (Predictor 10+) geri alır. */
function ongorusuz(v: Uint8Array, satir: number, adim: number, boy: number) {
  const s = new Uint8Array(satir * boy);
  for (let y = 0; y < boy; y++) {
    const tur = v[y * (satir + 1)];
    for (let x = 0; x < satir; x++) {
      const i = y * satir + x;
      const a = x >= adim ? s[i - adim] : 0;
      const b = y ? s[i - satir] : 0;
      const c = y && x >= adim ? s[i - satir - adim] : 0;
      let ek = 0;
      if (tur === 1) ek = a;
      else if (tur === 2) ek = b;
      else if (tur === 3) ek = (a + b) >> 1;
      else if (tur === 4) {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        ek = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      s[i] = v[y * (satir + 1) + 1 + x] + ek;
    }
  }
  return s;
}

/** Fotoğraf makinesinin yön etiketini (EXIF) atar: PDF onu saymaz, tarayıcı sayar. */
function exifsiz(j: Uint8Array) {
  const parcalar = [j.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= j.length && j[i] === 0xff && j[i + 1] !== 0xda) {
    const son = i + 2 + ((j[i + 2] << 8) | j[i + 3]);
    if (j[i + 1] !== 0xe1) parcalar.push(j.subarray(i, son));
    i = son;
  }
  parcalar.push(j.subarray(i));
  return new Blob(parcalar as BlobPart[], { type: 'image/jpeg' });
}

async function resmiKucult(ctx: PDFContext, ref: PDFRef, gorunen: { en: number; boy: number }, d: (typeof DUZEYLER)[Duzey]) {
  const x = ctx.lookup(ref);
  if (!(x instanceof PDFRawStream) || x.contents.length < 16_000) return;
  const s = x.dict;
  if (['SMask', 'Mask', 'ImageMask', 'Decode', 'SMaskInData'].some((a) => s.has(PDFName.of(a)))) return;
  if (sayi(al(ctx, s, 'BitsPerComponent')) !== 8) return;
  const n = kanal(ctx, al(ctx, s, 'ColorSpace'));
  const w = sayi(al(ctx, s, 'Width'));
  const h = sayi(al(ctx, s, 'Height'));
  if (!n || w < 16 || h < 16 || w * h > 60e6) return;
  const f = al(ctx, s, 'Filter');
  const suzgec = (f instanceof PDFArray ? f.asArray().map(String) : f ? [String(f)] : []).join(' ');
  const parm = al(ctx, s, 'DecodeParms');

  const oran = Math.min(1, Math.max((gorunen.en / 72) * d.dpi / w, (gorunen.boy / 72) * d.dpi / h));
  const kucul = oran < 0.85;
  const yw = kucul ? Math.max(1, Math.round(w * oran)) : w;
  const yh = kucul ? Math.max(1, Math.round(h * oran)) : h;

  let kaynak: ImageBitmapSource;
  if (suzgec === '/DCTDecode' || suzgec === '/FlateDecode /DCTDecode') {
    if (parm instanceof PDFDict) return;
    kaynak = exifsiz(suzgec === '/DCTDecode' ? x.contents : unzlibSync(x.contents));
  } else if (suzgec === '/FlateDecode' || !suzgec) {
    let ham = suzgec ? unzlibSync(x.contents) : x.contents;
    const ongoru = parm instanceof PDFDict ? sayi(al(ctx, parm, 'Predictor')) : 0;
    if (ongoru >= 10) ham = ongorusuz(ham, w * n, n, h);
    else if (ongoru > 1 || (parm && !(parm instanceof PDFDict))) return;
    if (ham.length < w * h * n) return;
    const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) rgba[i * 4 + k] = ham[i * n + (n === 3 ? k : 0)];
    kaynak = new ImageData(rgba, w, h);
  } else return;

  const bm = await createImageBitmap(kaynak, { colorSpaceConversion: 'none' });
  if (bm.width !== w || bm.height !== h) return;
  const tuval = new OffscreenCanvas(yw, yh);
  const c = tuval.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(bm, 0, 0, yw, yh);
  bm.close();
  const veri = new Uint8Array(await (await tuval.convertToBlob({ type: 'image/jpeg', quality: d.kalite })).arrayBuffer());
  // Boyutu değişmeyen resmi yeniden sıkıştırmak kalite götürür; ancak belirgin kazanç varsa yapılır.
  if (veri.length > x.contents.length * (kucul ? 0.95 : 0.8)) return;
  const yeni = s.clone(ctx);
  yeni.delete(PDFName.of('DecodeParms'));
  yeni.set(PDFName.of('Width'), PDFNumber.of(yw));
  yeni.set(PDFName.of('Height'), PDFNumber.of(yh));
  yeni.set(PDFName.of('Filter'), PDFName.of('DCTDecode'));
  // Tuval hep üç kanallı JPEG verir.
  if (n === 1) yeni.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'));
  ctx.assign(ref, PDFRawStream.of(yeni, veri));
}

function sikistir(ctx: PDFContext) {
  for (const [ref, o] of ctx.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.contents.length < 200 || o.dict.has(PDFName.of('Filter'))) continue;
    if (String(o.dict.get(PDFName.of('Type'))) === '/Metadata') continue;
    const veri = zlibSync(o.contents, { level: 9 });
    const s = o.dict.clone(ctx);
    s.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
    ctx.assign(ref, PDFRawStream.of(s, veri));
  }
}

/** Kökten ulaşılamayan nesneleri siler. */
function ayikla(ctx: PDFContext) {
  const gorulen = new Set<PDFRef>();
  const sira: (PDFObject | undefined)[] = Object.values(ctx.trailerInfo);
  while (sira.length) {
    const o = sira.pop();
    if (o instanceof PDFRef) {
      if (gorulen.has(o)) continue;
      gorulen.add(o);
      sira.push(ctx.lookup(o));
    } else if (o instanceof PDFDict) for (const [, v] of o.entries()) sira.push(v);
    else if (o instanceof PDFArray) sira.push(...o.asArray());
    else if (o instanceof PDFStream) sira.push(o.dict);
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) if (!gorulen.has(ref)) ctx.delete(ref);
}

export async function kucult(doc: PDFDocument, duzey: Duzey, o: { ilerle: Ilerle; iptal: AbortSignal }) {
  const ctx = doc.context;
  const sayfalar = doc.getPages();
  /** Her resmin belgede göründüğü en büyük boy (punto). */
  const gorunen = new Map<PDFRef, { en: number; boy: number }>();
  const tipler = new Map();
  const bekle = () => new Promise((r) => setTimeout(r));
  for (const [i, s] of sayfalar.entries()) {
    o.iptal.throwIfAborted();
    if (i % 10 === 0) {
      o.ilerle(i, sayfalar.length);
      await bekle();
    }
    s.node.delete(PDFName.of('Thumb'));
    try {
      for (const r of icerikOku(s, tipler).resimler) {
        const g = gorunen.get(r.ref);
        gorunen.set(r.ref, { en: Math.max(r.en, g?.en ?? 0), boy: Math.max(r.boy, g?.boy ?? 0) });
      }
    } catch (h) {
      console.warn('sayfa içeriği okunamadı', i + 1, h);
    }
  }
  let i = 0;
  for (const [ref, g] of gorunen) {
    o.iptal.throwIfAborted();
    o.ilerle(i++, gorunen.size);
    try {
      await resmiKucult(ctx, ref, g, DUZEYLER[duzey]);
    } catch (h) {
      console.warn('resim olduğu gibi bırakıldı', h);
    }
    await bekle();
  }
  sikistir(ctx);
  ayikla(ctx);
}
