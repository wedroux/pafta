// Karartma hiçbir zaman açık belgede uygulanmaz: kopyada uygulanır, baştan yazılır, temizlenir, doğrulanır.
import type { DocumentHandle, PageHandle } from '@embedpdf/engine-core/runtime';
type PageObjectInfo = Awaited<ReturnType<DocumentHandle['pages']['list']>>['pages'][number];
import type { Rect } from '@embedpdf/core-geometry';
import { PDFDocument, PDFName, PDFRawStream } from '@cantoo/pdf-lib';
import { dortgenKutusu, duz, icinde, karakterler, motorda, nefes, sayfaListesi } from './belge';
import { TUM_IZINLER } from '../../ortak/pdflib';
import { akisMetni, sayfayiResimle, supheli, temizle } from './temizle';

export type Isaretli = { sira: number; kutular: Rect[]; refler: unknown[] };
export type Hazir = {
  veri: Uint8Array;
  sayfalar: Isaretli[];
  /** Kutuların altındaki metin ve uzun sözcükleri. */
  terimler: string[];
  /** Karartılan bir sözcüğün kutular dışında da geçtiği sayfalar (1'den). */
  baskaYerde: number[];
  adet: number;
};

export async function hazirla(veri: Uint8Array, sifre: string | undefined, ilerleme?: (s: string) => void): Promise<Hazir> {
  return motorda(veri, sifre, async (d) => {
    const liste = await sayfaListesi(d);
    const sayfalar: Isaretli[] = [];
    const terimler = new Set<string>();
    const metinler: string[] = [];
    const altinda: string[][] = [];
    let adet = 0;
    for (const [sira, p] of liste.entries()) {
      if (sira % 10 === 9) {
        ilerleme?.(`${sira + 1} / ${liste.length} sayfa okundu`);
        await nefes();
      }
      const s = d.page(p.ref);
      const notlar = (await s.annotations.list()).annotations.filter((a) => a.subtype === 'redact');
      metinler.push(duz((await s.text.get()).text));
      if (!notlar.length) continue;
      adet += notlar.length;
      const kutular = notlar.flatMap((a) => {
        const r = a as unknown as { rect: Rect; quadPoints?: object[] };
        return r.quadPoints?.length ? r.quadPoints.map(dortgenKutusu) : [r.rect];
      });
      sayfalar.push({ sira, kutular, refler: notlar.map((a) => a.ref) });
      const k = await karakterler(s);
      altinda[sira] = [];
      for (const kutu of kutular) {
        const sirada = k.filter((c) => icinde(c.kutu, kutu)).map((c) => c.i).sort((x, y) => x - y);
        // Aradaki boşluk karakterleri kutusuzdur; birkaç atlamayı aynı parça say.
        for (let i = 0, bas = 0; i < sirada.length; i++) {
          if (i + 1 < sirada.length && sirada[i + 1] - sirada[i] <= 3) continue;
          const parca = (await s.text.slice({ start: sirada[bas], count: sirada[i] - sirada[bas] + 1 })).trim();
          bas = i + 1;
          if (duz(parca).length < 3) continue;
          altinda[sira].push(duz(parca));
          terimler.add(parca);
          for (const x of parca.split(/[\s,;:()]+/)) if (x.length >= 4 || /\d{3}/.test(x)) terimler.add(x.replace(/[.]+$/, ''));
        }
      }
    }
    const baskaYerde = new Set<number>();
    const say = (m: string, t: string) => m.split(t).length - 1;
    for (const t of [...terimler].map(duz).filter((x) => x.length >= 4))
      metinler.forEach((m, sira) => {
        if (say(m, t) > (altinda[sira] ?? []).reduce((n, a) => n + say(a, t), 0)) baskaYerde.add(sira + 1);
      });
    return { veri, sayfalar, terimler: [...terimler], baskaYerde: [...baskaYerde].sort((a, b) => a - b), adet };
  });
}

/** Deneme kopyasında dolgu bu renktedir; böylece dolguyu bulup kaldırır, altında ne kaldığına bakarız. */
const IZ = [0xfe, 0x01, 0xfd];

async function uygulanmis(h: Hazir, sifre: string | undefined, dolgu?: string): Promise<Uint8Array> {
  return motorda(h.veri, sifre, async (d) => {
    const liste = await sayfaListesi(d);
    for (const s of h.sayfalar) {
      const sayfa = d.page(liste[s.sira].ref);
      if (dolgu)
        for (const ref of s.refler)
          await sayfa.annotations.update(ref as Parameters<PageHandle['annotations']['update']>[0], { subtype: 'redact', interiorColor: dolgu } as never);
      const sonuc = await d.redaction!.apply({ pages: [liste[s.sira].ref] });
      if (sonuc.results.some((r) => r.status !== 'applied')) throw `${s.sira + 1}. sayfa karartılamadı. Dosya üretilmedi.`;
      await nefes();
    }
    return d.download({ mode: 'rewrite' });
  });
}

/** Deneme kopyasından dolgu biçimlerini boşaltır. Bulunamazsa kanıt da yoktur. */
async function dolguyuKaldir(veri: Uint8Array, sifre: string | undefined) {
  const doc = await PDFDocument.load(veri, { password: sifre, updateMetadata: false });
  let bulunan = 0;
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const m = /^\s*([\d.]+) ([\d.]+) ([\d.]+) rg\s+(?:(?:[\d.-]+|re|m|l|h|f\*?)\s+)+$/.exec(`${akisMetni(o).slice(0, 4000)}\n`);
    if (!m || IZ.some((x, i) => Math.abs(+m[i + 1] - x / 255) > 0.002)) continue;
    doc.context.assign(ref, doc.context.stream('', { Type: 'XObject', Subtype: 'Form', BBox: o.dict.get(PDFName.of('BBox'))! }));
    bulunan++;
  }
  if (sifre) doc.encrypt({ userPassword: sifre, ownerPassword: sifre });
  return { veri: await doc.save({ updateFieldAppearances: false }), bulunan };
}

const icerde = (k: Rect, pay: number): Rect => ({ x: k.x + pay, y: k.y + pay, width: Math.max(1, k.width - 2 * pay), height: Math.max(1, k.height - 2 * pay) });

/** Sayfanın (ya da bir parçasının) pikselleri; döndürülmemiş, sayfa uzayında. */
export const ciz = (s: PageHandle, o: object) =>
  (s.render as unknown as { raw: (o: object) => Promise<{ width: number; height: number; data: ArrayBuffer }> }).raw(o);

/** Kutunun içi tek renk mi: öyleyse görülebilir hiçbir şey kalmamıştır. */
async function tekduze(s: PageHandle, kutu: Rect) {
  const im = await ciz(s, {
    target: { kind: 'rect', rect: icerde(kutu, 1.5) },
    viewport: { kind: 'scale', scale: 2 },
  });
  const p = new Uint8Array(im.data);
  for (let c = 0; c < 3; c++) {
    let az = 255;
    let cok = 0;
    for (let i = c; i < p.length; i += 4) {
      if (p[i] < az) az = p[i];
      if (p[i] > cok) cok = p[i];
    }
    if (cok - az > 24) return false;
  }
  return true;
}

const metinKaldi = async (s: PageHandle, kutular: Rect[]) => {
  const k = await karakterler(s);
  return kutular.some((b) => k.some((c) => icinde(c.kutu, icerde(b, 1))));
};

/** Sayfayı 200 nokta/inç çizip kutuları resmin üstüne boyar. */
async function resmi(s: PageHandle, p: PageObjectInfo, kutular: Rect[]) {
  const olcek = Math.min(200 / 72, 4000 / Math.max(p.size.width, p.size.height));
  const g = await ciz(s, { viewport: { kind: 'scale', scale: olcek } });
  const t = new OffscreenCanvas(g.width, g.height);
  const c = t.getContext('2d')!;
  c.putImageData(new ImageData(new Uint8ClampedArray(g.data), g.width, g.height), 0, 0);
  // Saydam kalan yer JPEG'de siyah çıkmasın.
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = '#fff';
  c.fillRect(0, 0, t.width, t.height);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  const o = g.width / p.size.width;
  for (const k of kutular) c.fillRect(Math.floor(k.x * o), Math.floor(k.y * o), Math.ceil(k.width * o) + 1, Math.ceil(k.height * o) + 1);
  return new Uint8Array(await (await t.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
}

export async function uygula(h: Hazir, sifre: string | undefined, hepsiResim: boolean) {
  const resim = new Set<number>(hepsiResim ? h.sayfalar.map((s) => s.sira) : []);

  if (!hepsiResim) {
    const deneme = await dolguyuKaldir(await uygulanmis(h, sifre, `#${IZ.map((x) => x.toString(16).padStart(2, '0')).join('')}`), sifre);
    if (!deneme.bulunan) h.sayfalar.forEach((s) => resim.add(s.sira));
    else
      await motorda(deneme.veri, sifre, async (d) => {
        const liste = await sayfaListesi(d);
        for (const s of h.sayfalar) {
          const sayfa = d.page(liste[s.sira].ref);
          for (const k of s.kutular) if (!(await tekduze(sayfa, k))) resim.add(s.sira);
          await nefes();
        }
      });
  }

  const karartilmis = await uygulanmis(h, sifre);
  const doc = await PDFDocument.load(karartilmis, { password: sifre, updateMetadata: false });
  for (const s of h.sayfalar) if (supheli(doc, s.sira, h.terimler)) resim.add(s.sira);
  if (resim.size)
    await motorda(karartilmis, sifre, async (d: DocumentHandle) => {
      const liste = await sayfaListesi(d);
      for (const s of h.sayfalar.filter((x) => resim.has(x.sira))) {
        const p = liste[s.sira];
        await sayfayiResimle(doc, s.sira, await resmi(d.page(p.ref), p, s.kutular), p.pdfCropBox);
        await nefes();
      }
    });
  temizle(doc, h.terimler);
  if (sifre) doc.encrypt({ userPassword: sifre, ownerPassword: sifre, permissions: TUM_IZINLER });
  const veri = await doc.save({ updateFieldAppearances: false });

  // Son denetim üretilen dosyanın kendisinde.
  await motorda(veri, sifre, async (d) => {
    const liste = await sayfaListesi(d);
    let tamam = liste.length === doc.getPageCount();
    for (const s of h.sayfalar) if (await metinKaldi(d.page(liste[s.sira].ref), s.kutular)) tamam = false;
    if (!tamam) throw 'Karartma doğrulanamadı, dosya üretilmedi. Belge olduğu gibi duruyor.';
  });
  return { veri, resimSayfalari: [...resim].map((i) => i + 1).sort((a, b) => a - b) };
}
