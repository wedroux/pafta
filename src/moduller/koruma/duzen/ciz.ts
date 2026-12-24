// Sayfaya ekranda görüldüğü yönde yazmak: döndürme ve kaymış kutular tek dönüşümde çözülür.
import {
  concatTransformationMatrix,
  degrees,
  PDFArray,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from '@cantoo/pdf-lib';
import { yaziGom } from '../../../ortak/pdflib';

export type Matris = [number, number, number, number, number, number];

/** Görünen kutu (CropBox ∩ MediaBox), ekrandaki genişlik/yükseklik ve ekran → PDF dönüşümü (sol alt köşe 0,0). */
export function yerlesim(sayfa: PDFPage) {
  const c = sayfa.getCropBox();
  const m = sayfa.getMediaBox();
  const x = Math.max(c.x, m.x);
  const y = Math.max(c.y, m.y);
  const w = Math.min(c.x + c.width, m.x + m.width) - x;
  const h = Math.min(c.y + c.height, m.y + m.height) - y;
  const aci = ((sayfa.getRotation().angle % 360) + 360) % 360;
  const yan = aci === 90 || aci === 270;
  const matris: Matris =
    aci === 90 ? [0, 1, -1, 0, x + w, y] : aci === 180 ? [-1, 0, 0, -1, x + w, y + h] : aci === 270 ? [0, -1, 1, 0, x, y + h] : [1, 0, 0, 1, x, y];
  const nokta = (u: number, v: number) => [matris[0] * u + matris[2] * v + matris[4], matris[1] * u + matris[3] * v + matris[5]];
  return { x, y, w, h, aci, W: yan ? h : w, H: yan ? w : h, matris, nokta };
}

/** `ciz` ekran koordinatlarında çizer; `alta` yazılanı sayfanın mevcut içeriğinin altına koyar. */
export function ekranda(sayfa: PDFPage, ciz: (W: number, H: number) => void, alta = false) {
  const { W, H, matris } = yerlesim(sayfa);
  sayfa.pushOperators(pushGraphicsState(), concatTransformationMatrix(...matris));
  ciz(W, H);
  sayfa.pushOperators(popGraphicsState());
  if (!alta) return;
  const akislar = sayfa.node.Contents();
  if (akislar instanceof PDFArray) {
    const son = akislar.size() - 1;
    akislar.insert(0, akislar.get(son));
    akislar.remove(son + 1);
  }
}

const MM = 72 / 25.4;
const SIYAH = rgb(0.1, 0.1, 0.1);

export type Yer = 'alt-sol' | 'alt-orta' | 'alt-sag' | 'ust-sol' | 'ust-orta' | 'ust-sag';

function satir(sayfa: PDFPage, yazi: PDFFont, metin: string, yer: Yer, enCok?: number) {
  if (!metin) return;
  ekranda(sayfa, (W, H) => {
    const kenar = 28;
    const sinir = enCok ?? W - 2 * kenar;
    const boy = Math.min(10, (10 * sinir) / Math.max(1, yazi.widthOfTextAtSize(metin, 10)));
    const en = yazi.widthOfTextAtSize(metin, boy);
    const [dikey, yatay] = yer.split('-');
    sayfa.drawText(metin, {
      x: yatay === 'sol' ? kenar : yatay === 'sag' ? W - kenar - en : (W - en) / 2,
      y: dikey === 'alt' ? 22 : H - 22 - boy * 0.7,
      size: boy,
      font: yazi,
      color: SIYAH,
    });
  });
}

/** `sayfalar` belge içindeki sıralar, `gercek` aynı sırayla asıl belgedeki sayfa numaraları (önizlemede tek sayfa gelir). */
export type Secim = { sira: number; gercek: number }[];

export type Numara = { yer: Yer; bicim: 'n' | 'n/t' | 'sayfa'; bas: number };

export async function numaraEkle(doc: PDFDocument, secim: Secim, o: Numara, sirasi: (gercek: number) => number, adet: number) {
  const yazi = await yaziGom(doc);
  for (const { sira, gercek } of secim) {
    const n = o.bas + sirasi(gercek);
    const metin = o.bicim === 'n' ? `${n}` : o.bicim === 'n/t' ? `${n} / ${o.bas + adet - 1}` : `Sayfa ${n}`;
    satir(doc.getPages()[sira], yazi, metin, o.yer);
  }
}

export const KUTULAR: Yer[] = ['ust-sol', 'ust-orta', 'ust-sag', 'alt-sol', 'alt-orta', 'alt-sag'];

export async function bilgiEkle(doc: PDFDocument, secim: Secim, kutular: Partial<Record<Yer, string>>, b: { toplam: number; dosya: string }) {
  const yazi = await yaziGom(doc);
  const tarih = new Date().toLocaleDateString('tr-TR');
  for (const { sira, gercek } of secim) {
    const sayfa = doc.getPages()[sira];
    const { W } = yerlesim(sayfa);
    for (const yer of KUTULAR) {
      const metin = (kutular[yer] ?? '')
        .replaceAll('{sayfa}', String(gercek))
        .replaceAll('{toplam}', String(b.toplam))
        .replaceAll('{tarih}', tarih)
        .replaceAll('{dosya}', b.dosya);
      const dolu = KUTULAR.filter((k) => k.startsWith(yer.slice(0, 3)) && kutular[k]).length;
      satir(sayfa, yazi, metin, yer, dolu > 1 ? (W - 56) / 3 - 6 : undefined);
    }
  }
}

export type Filigran = {
  metin: string;
  resim: Uint8Array | null;
  saydamlik: number;
  /** Sayfa genişliğinin yüzdesi. */
  boy: number;
  egim: number;
  alta: boolean;
  renk: 'gri' | 'kirmizi' | 'mavi';
};

const RENK = { gri: rgb(0.4, 0.4, 0.4), kirmizi: rgb(0.79, 0.23, 0.13), mavi: rgb(0.12, 0.31, 0.64) };

export async function filigranEkle(doc: PDFDocument, secim: Secim, o: Filigran) {
  const yazi = o.resim ? null : await yaziGom(doc, true);
  const resim: PDFImage | null = o.resim ? await (o.resim[0] === 0x89 ? doc.embedPng(o.resim) : doc.embedJpg(o.resim)) : null;
  const a = (o.egim * Math.PI) / 180;
  for (const { sira } of secim) {
    const sayfa = doc.getPages()[sira];
    ekranda(
      sayfa,
      (W, H) => {
        const en = (W * o.boy) / 100;
        const punto = yazi ? en / Math.max(0.01, yazi.widthOfTextAtSize(o.metin, 1)) : 0;
        // Yazıda ortalanan büyük harf yüksekliğidir, resimde resmin tamamı.
        const yuk = resim ? (en * resim.height) / resim.width : punto * 0.7;
        const ortak = {
          x: W / 2 - (en / 2) * Math.cos(a) + (yuk / 2) * Math.sin(a),
          y: H / 2 - (en / 2) * Math.sin(a) - (yuk / 2) * Math.cos(a),
          rotate: degrees(o.egim),
          opacity: o.saydamlik,
        };
        if (resim) sayfa.drawImage(resim, { ...ortak, width: en, height: yuk });
        else sayfa.drawText(o.metin, { ...ortak, size: punto, font: yazi!, color: RENK[o.renk] });
      },
      o.alta,
    );
  }
}

export type Kenarlar = { ust: number; alt: number; sol: number; sag: number };

export function kirpMm(doc: PDFDocument, secim: Secim, k: Kenarlar) {
  for (const { sira, gercek } of secim) {
    const sayfa = doc.getPages()[sira];
    const { W, H, nokta } = yerlesim(sayfa);
    const [sol, sag, alt, ust] = [k.sol, k.sag, k.alt, k.ust].map((v) => Math.max(0, v) * MM);
    if (W - sol - sag < 36 || H - ust - alt < 36) throw `${gercek}. sayfada geriye bir şey kalmıyor. Kenar payını küçült.`;
    const [a, b] = [nokta(sol, alt), nokta(W - sag, H - ust)];
    sayfa.setCropBox(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  }
}

export function kirpGeriAl(doc: PDFDocument, secim: Secim) {
  for (const { sira } of secim) {
    const sayfa = doc.getPages()[sira];
    const m = sayfa.getMediaBox();
    sayfa.setCropBox(m.x, m.y, m.width, m.height);
  }
}

export type Yaprak = { n: 2 | 4 | 6 | 9; yon: 'dikey' | 'yatay'; cerceve: boolean };

const A4 = [595.28, 841.89];
const IZGARA = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3] } as const;

/** `kaynak` işaretleri ve form değerleri sayfaya basılmış kopyadır. */
export async function yaprakDiz(kaynak: PDFDocument, o: Yaprak) {
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const { translate, scale } = await import('@cantoo/pdf-lib');
  const cikti = await PDFDocument.create();
  const [en, boy] = o.yon === 'dikey' ? A4 : [A4[1], A4[0]];
  const [az, cok] = IZGARA[o.n];
  const [sutun, satirSayisi] = o.yon === 'dikey' ? [az, cok] : [cok, az];
  const dis = 18;
  const ara = 10;
  const gen = (en - 2 * dis - (sutun - 1) * ara) / sutun;
  const yuk = (boy - 2 * dis - (satirSayisi - 1) * ara) / satirSayisi;
  let yaprak!: PDFPage;
  for (const [i, s] of kaynak.getPages().entries()) {
    const yer = i % o.n;
    if (yer === 0) yaprak = cikti.addPage([en, boy]);
    if (i % 20 === 19) await new Promise((r) => setTimeout(r));
    const { x, y, w, h, aci, W, H } = yerlesim(s);
    const olcek = Math.min(gen / W, yuk / H);
    const sol = dis + (yer % sutun) * (gen + ara) + (gen - W * olcek) / 2;
    const alt = boy - dis - Math.floor(yer / sutun) * (yuk + ara) - yuk + (yuk - H * olcek) / 2;
    // İçeriği olmayan boş sayfa gömülemez; yeri boş kalır.
    if (s.node.Contents()) {
      const gomulu = await cikti.embedPage(s, { left: x, bottom: y, right: x + w, top: y + h });
      const don: Matris = aci === 90 ? [0, -1, 1, 0, 0, w] : aci === 180 ? [-1, 0, 0, -1, w, h] : aci === 270 ? [0, 1, -1, 0, h, 0] : [1, 0, 0, 1, 0, 0];
      yaprak.pushOperators(pushGraphicsState(), translate(sol, alt), scale(olcek, olcek), concatTransformationMatrix(...don));
      yaprak.drawPage(gomulu, { x: 0, y: 0 });
      yaprak.pushOperators(popGraphicsState());
    }
    if (o.cerceve) yaprak.drawRectangle({ x: sol, y: alt, width: W * olcek, height: H * olcek, borderColor: rgb(0.6, 0.6, 0.6), borderWidth: 0.5 });
  }
  return cikti;
}
