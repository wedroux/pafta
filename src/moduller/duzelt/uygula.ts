// Düzeltilen satırları belgeye işler ve sonucu denetler: değişen satırların dışında tek nokta bile oynamamalı.
import { PDFDict, PDFName, type PDFArray, type PDFDocument } from '@cantoo/pdf-lib';
import type { DocumentHandle } from '@embedpdf/engine-core/runtime';
import type { Rect } from '@embedpdf/core-geometry';
import { pdfLibYaz, pdfLibYukle } from '../../ortak/pdflib';
import { duz, icinde, karakterler, motorda, sayfaListesi } from '../koruma/belge';
import { artiklariAt, kullanilmayanlariAt } from '../koruma/temizle';
import { ciz } from '../koruma/uygula';
import { coz, koseler, yaz, type Degisen, type EkHarita, type KodBul, type Model, type Satir, type Tipi } from './satir';
import { yedekHazirla } from './yazitipi';

export type Sayfa = {
  /** Yalnız bu sayfayı taşıyan küçük belge; önizleme bunun üstünde çalışır. */
  veri: Uint8Array;
  model: Model;
  /** Satırların sayfa uzayındaki kutuları (sol üstten, y aşağı). */
  kutular: Rect[];
  ek: EkHarita;
  kirp: { left: number; top: number; en: number; boy: number };
  /** Yazı tipi ve kod başına: harf gerçekten çiziliyor mu. */
  cizilen: Map<string, boolean>;
};
export type Onizleme = { satir: number; kutu: Rect; url: string; tasiyor: boolean };

const ILK = 0;

export async function sayfaAc(veri: Uint8Array): Promise<Sayfa> {
  const doc = await pdfLibYukle(veri, undefined);
  let model = coz(doc.getPage(ILK));
  return motorda(veri, undefined, async (d) => {
    const p = (await sayfaListesi(d))[ILK];
    const { left, top, right, bottom } = p.pdfCropBox;
    const kirp = { left, top, en: right - left, boy: top - bottom };
    // Dosyanın söylemediği harfleri motor okur; harfler yerlerinden eşlenir.
    const ek: EkHarita = [];
    const bilinmeyen = model.glifler.filter((g) => g.uni === '\ufffd');
    if (bilinmeyen.length) {
      const s = d.page(p.ref);
      const k = await karakterler(s);
      for (const g of bilinmeyen) {
        const no = model.tipNo[g.g];
        if (ek[no]?.has(g.kod)) continue;
        const [c, y] = [model.gosterimler[g.g].m, g.v + 0.25 * g.boy];
        const o = Math.hypot(c[0], c[1]);
        const yon = [c[0] / o, c[1] / o];
        const u = g.u + g.en / 2;
        const nokta = { x: u * yon[0] - y * yon[1] - left, y: top - (u * yon[1] + y * yon[0]) };
        const uzak = (r: Rect) => Math.hypot(r.x + r.width / 2 - nokta.x, r.y + r.height / 2 - nokta.y);
        const yakin = k.filter((h) => icinde({ x: nokta.x, y: nokta.y, width: 0, height: 0 }, h.kutu)).sort((a, b) => uzak(a.kutu) - uzak(b.kutu) || a.i - b.i);
        // Birden çok harf ancak bitişikse (tek çizimle "fi") alınır; üst üste binen komşu harf sayılmaz.
        const ilk = yakin[0]?.kutu;
        const bulunan = yakin.filter(({ kutu }) => kutu === ilk || ilk.width < 0.9 * g.en || (Math.abs(kutu.x - ilk.x) < 0.1 && Math.abs(kutu.width - ilk.width) < 0.1)).sort((a, b) => a.i - b.i);
        if (!bulunan.length || bulunan.length > 3) continue;
        let harf = '';
        for (const h of bulunan) harf += await s.text.slice({ start: h.i, count: 1 });
        (ek[no] ??= new Map()).set(g.kod, harf);
      }
      model = coz(doc.getPage(ILK), ek);
    }
    return { veri, model, kutular: model.satirlar.map((x) => satirKutusu(kirp, x)), ek, kirp, cizilen: new Map() };
  });
}

function satirKutusu(kirp: Sayfa['kirp'], satir: Satir, u0 = satir.u0, u1 = satir.u1): Rect {
  const k = koseler(satir, u0, u1);
  const xs = k.map(([x]) => x - kirp.left);
  const ys = k.map(([, y]) => kirp.top - y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

const gomulu = (t: Tipi) => {
  const { context } = t.font;
  const al = (d: PDFDict, a: string) => context.lookup(d.get(PDFName.of(a)));
  const alt = t.iki ? context.lookup((al(t.font, 'DescendantFonts') as PDFArray).get(0)) : t.font;
  if (al(t.font, 'Subtype') === PDFName.of('Type3')) return true;
  const f = alt instanceof PDFDict ? al(alt, 'FontDescriptor') : null;
  return f instanceof PDFDict && ['FontFile', 'FontFile2', 'FontFile3'].some((a) => f.has(PDFName.of(a)));
};

const ANSI = (() => {
  const l = new Map<string, number>();
  const coz = new TextDecoder('windows-1252');
  for (let k = 33; k < 256; k++) if (k < 127 || k > 159) l.set(coz.decode(new Uint8Array([k])), k);
  return l;
})();

/** Harfin yazı tipindeki olası kodu. Sayfada görülen kesindir (`true`), ötekiler çizilip denenir. */
function aday(t: Tipi, harf: string): [number, boolean] | null {
  const g = t.gorulen.get(harf);
  if (g !== undefined) return [g, true];
  for (const [k, u] of t.harita) if (u === harf) return [k, harf === ' '];
  if (t.iki || gomulu(t)) return null;
  // Dosyaya gömülmemiş yazı tipini her program kendisi tamamlar; Latin harflerin hepsi vardır.
  const e = t.font.context.lookup(t.font.get(PDFName.of('Encoding')));
  const farkli = e instanceof PDFDict && e.has(PDFName.of('Differences'));
  const k = ANSI.get(harf);
  return !farkli && k !== undefined && (k < 127 || e !== undefined) && !(k === 39 || k === 96) ? [k, true] : null;
}

/** Alt kümesi alınmış yazı tipinde adı duran ama çizimi silinmiş harfler olur: denenecek harfler boş bir sayfaya çizilir. */
async function dene(s: Sayfa, l: [number, number][]) {
  const H = 60;
  const doc = await pdfLibYukle(s.veri, undefined);
  const m = coz(doc.getPage(ILK), s.ek);
  const sayfa = doc.addPage([H * l.length, H]);
  const tipler = doc.context.obj({});
  let akis = '';
  l.forEach(([no, kod], i) => {
    const t = m.tipler[no];
    tipler.set(PDFName.of(`D${no}`), doc.context.getObjectRef(t.font) ?? t.font);
    akis += `BT /D${no} 30 Tf ${i * H + 12} 18 Td <${kod.toString(16).padStart(t.iki ? 4 : 2, '0')}> Tj ET\n`;
  });
  sayfa.node.set(PDFName.of('Resources'), doc.context.obj({ Font: tipler }));
  sayfa.node.set(PDFName.of('Contents'), doc.context.register(doc.context.flateStream(akis)));
  await motorda(await doc.save({ updateFieldAppearances: false }), undefined, async (d) => {
    const im = await ciz(d.page((await sayfaListesi(d))[1].ref), { viewport: { kind: 'scale', scale: 1 } });
    const p = new Uint8Array(im.data);
    l.forEach(([no, kod], i) => {
      let dolu = false;
      for (let y = 0; y < im.height && !dolu; y++) for (let x = i * H; x < (i + 1) * H && !dolu; x++) dolu = p[(y * im.width + x) * 4 + 3] > 0 && p[(y * im.width + x) * 4] < 128;
      s.cizilen.set(`${no}:${kod}`, dolu);
    });
  });
}

async function kodlar(s: Sayfa, degisenler: Degisen[]): Promise<{ bul: KodBul; eksik: Set<number> }> {
  const istenen: [number, string][] = [];
  for (const d of degisenler) {
    const tipler = new Set(s.model.satirlar[d.satir].ogeler.flatMap((o) => (o.glif ? [s.model.tipNo[o.glif.g]] : [])));
    for (const no of tipler) for (const h of new Set(d.metin)) istenen.push([no, h]);
  }
  const denenecek = new Map<string, [number, number]>();
  for (const [no, h] of istenen) {
    const a = aday(s.model.tipler[no], h);
    if (a && !a[1] && !s.cizilen.has(`${no}:${a[0]}`)) denenecek.set(`${no}:${a[0]}`, [no, a[0]]);
  }
  if (denenecek.size) await dene(s, [...denenecek.values()]);
  const bul: KodBul = (no, h) => {
    const a = aday(s.model.tipler[no], h);
    return a && (a[1] || s.cizilen.get(`${no}:${a[0]}`)) ? a[0] : null;
  };
  return { bul, eksik: new Set(istenen.filter(([no, h]) => h !== ' ' && bul(no, h) === null).map(([no]) => no)) };
}

/** Belgenin bir sayfasındaki satırları değiştirir. */
async function sayfayaYaz(doc: PDFDocument, no: number, s: Sayfa, degisenler: Degisen[]) {
  const m = coz(doc.getPage(no), s.ek);
  if (degisenler.some((d) => m.satirlar[d.satir]?.metin !== s.model.satirlar[d.satir].metin)) throw `${no + 1}. sayfa bu arada değişmiş. Vazgeçip yeniden dene.`;
  const { bul, eksik } = await kodlar(s, degisenler);
  const yedek = await yedekHazirla(doc, [...eksik].map((i) => m.tipler[i]), degisenler.map((d) => d.metin).join(''));
  return yaz(m, degisenler, bul, yedek);
}

async function toparla(doc: PDFDocument, formDegisti: boolean) {
  await doc.flush();
  if (formDegisti) kullanilmayanlariAt(doc);
  artiklariAt(doc);
}

type Cizim = { width: number; height: number; data: ArrayBuffer };
const bas = async (d: DocumentHandle, i: number) => {
  const s = d.page((await sayfaListesi(d))[i].ref);
  return { resim: (await ciz(s, { viewport: { kind: 'scale', scale: 1 } })) as Cizim, metin: duz((await s.text.get()).text) };
};

/** Kutuların dışında kalan her nokta aynı mı. */
function disiAyni(a: Cizim, b: Cizim, kutular: Rect[]) {
  if (a.width !== b.width || a.height !== b.height) return false;
  const [x, y] = [new Uint8Array(a.data), new Uint8Array(b.data)];
  const pay = 2;
  for (let i = 0; i < x.length; i += 4) {
    if (Math.abs(x[i] - y[i]) < 12 && Math.abs(x[i + 1] - y[i + 1]) < 12 && Math.abs(x[i + 2] - y[i + 2]) < 12) continue;
    const [px, py] = [(i / 4) % a.width, Math.floor(i / 4 / a.width)];
    if (!kutular.some((k) => px >= k.x - pay && px <= k.x + k.width + pay && py >= k.y - pay && py <= k.y + k.height + pay)) return false;
  }
  return true;
}

const TUTMADI = 'Bu yazı, sayfanın geri kalanı bozulmadan değiştirilemiyor. Belge olduğu gibi duruyor.';
type Basili = Awaited<ReturnType<typeof bas>>;
function denetle(eski: Basili, yeni: Basili, s: Sayfa, degisenler: Degisen[], kutular: Rect[]) {
  if (!disiAyni(eski.resim, yeni.resim, kutular)) throw TUTMADI;
  // Motor üssü satır sonuna atabildiği için sıraya değil harf sayılarına bakılır: eskiler gitmiş, yeniler gelmiş mi.
  const say = (m: string) => [...duz(m)].reduce((l, h) => l.set(h, (l.get(h) ?? 0) + 1), new Map<string, number>());
  const [a, b] = [say(eski.metin), say(yeni.metin)];
  const e = say(degisenler.map((d) => s.model.satirlar[d.satir].metin).join(''));
  const y = say(degisenler.map((d) => d.metin).join(''));
  for (const h of new Set([...e.keys(), ...y.keys()])) {
    const once = a.get(h) ?? 0;
    const giden = e.get(h) ?? 0;
    // Motorun hiç okuyamadığı harf üzerinden hüküm verilmez.
    if (h !== '\ufffd' && once >= giden && (b.get(h) ?? 0) !== once - giden + (y.get(h) ?? 0)) throw TUTMADI;
  }
}

const birlesik = (a: Rect, b: Rect): Rect => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, width: Math.max(a.x + a.width, b.x + b.width) - x, height: Math.max(a.y + a.height, b.y + b.height) - y };
};
const kutulari = (s: Sayfa, uclar: { satir: number; u0: number; u1: number }[]) =>
  uclar.map((u) => {
    const satir = s.model.satirlar[u.satir];
    const k = birlesik(s.kutular[u.satir], satirKutusu(s.kirp, satir, u.u0, Math.max(u.u0, u.u1)));
    const pay = 0.15 * satir.boy;
    return { x: k.x - pay, y: k.y - pay, width: k.width + 2 * pay, height: k.height + 2 * pay };
  });

/** Değişen satırların, sonucun kendisinden kesilmiş resimleri. */
export async function onizle(s: Sayfa, degisenler: Degisen[], olcek: number): Promise<Onizleme[]> {
  const doc = await pdfLibYukle(s.veri, undefined);
  const { uclar, formDegisti } = await sayfayaYaz(doc, ILK, s, degisenler);
  await toparla(doc, formDegisti);
  const veri = await doc.save({ updateFieldAppearances: false });
  const kutular = kutulari(s, uclar);
  const eski = await motorda(s.veri, undefined, (d) => bas(d, ILK));
  return motorda(veri, undefined, async (d) => {
    denetle(eski, await bas(d, ILK), s, degisenler, kutular);
    const sayfa = d.page((await sayfaListesi(d))[ILK].ref);
    const l: Onizleme[] = [];
    for (const [i, u] of uclar.entries()) {
      const k = kutular[i];
      const [x, y] = [Math.max(0, k.x), Math.max(0, k.y)];
      const kutu = { x, y, width: Math.min(s.kirp.en, k.x + k.width) - x, height: Math.min(s.kirp.boy, k.y + k.height) - y };
      const im = await sayfa.render.image({ target: { kind: 'rect', rect: kutu }, viewport: { kind: 'scale', scale: olcek } });
      l.push({ satir: u.satir, kutu, url: URL.createObjectURL(await im.blob()), tasiyor: u.u1 > Math.max(s.model.satirlar[u.satir].sinir, s.model.satirlar[u.satir].u1 + 0.01) });
    }
    return l;
  });
}

/** Bütün düzeltmeleri belgenin güncel hâline işler; `sira`: sayfanın belgedeki yeri. */
export async function hepsiniYaz(veri: Uint8Array, sifre: string | undefined, sayfalar: { sira: number; s: Sayfa; degisenler: Degisen[] }[]) {
  const doc = await pdfLibYukle(veri, sifre);
  const kutular: Rect[][] = [];
  let form = false;
  for (const x of sayfalar) {
    const r = await sayfayaYaz(doc, x.sira, x.s, x.degisenler);
    kutular.push(kutulari(x.s, r.uclar));
    form ||= r.formDegisti;
  }
  await toparla(doc, form);
  const yeni = await pdfLibYaz(doc, sifre);
  const oku = (v: Uint8Array) =>
    motorda(v, sifre, async (d) => {
      const l: Basili[] = [];
      for (const x of sayfalar) l.push(await bas(d, x.sira));
      return { l, adet: (await sayfaListesi(d)).length };
    });
  const [a, b] = [await oku(veri), await oku(yeni)];
  if (a.adet !== b.adet) throw TUTMADI;
  sayfalar.forEach((x, i) => denetle(a.l[i], b.l[i], x.s, x.degisenler, kutular[i]));
  return yeni;
}
