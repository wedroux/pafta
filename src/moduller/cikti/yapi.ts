// Sayfalardan belge yapısı çıkarır: okuma sırası, başlık, paragraf, liste, tablo, resim.
import { boundaryTextOffset } from '@embedpdf/engine-core';
import type { PDFDocument } from '@cantoo/pdf-lib';
import { motor } from '../../motor';
import type { Baglam } from '../../modul';
import { pdfLibAc } from '../../ortak/pdflib';
import { icerikOku, jpegHam, type Icerik, type ResimYeri } from './icerik';

export type Parca = { m: string; k: boolean; i: boolean };
export type Resim = { veri: Uint8Array; uzanti: 'png' | 'jpg'; en: number; boy: number; sayfa: number };
export type Blok =
  | { tur: 'baslik'; duzey: 1 | 2 | 3; parcalar: Parca[] }
  | { tur: 'paragraf'; parcalar: Parca[] }
  | { tur: 'madde'; sirali: boolean; duzey: number; isaret: string; parcalar: Parca[] }
  | { tur: 'tablo'; satirlar: string[][] }
  | ({ tur: 'resim' } & Resim);

export type Ilerle = (biten: number, toplam: number) => void;
type Kutu = { x0: number; y0: number; x1: number; y1: number };
type Glif = Kutu & { m: string; boy: number; k: boolean; i: boolean; ayri: boolean };
/** Bir satırın araya büyük boşluk ya da çizgi girmeyen parçası. */
type Dilim = Kutu & { tur: 'yazi'; boy: number; parcalar: Parca[] };
type Tablo = Kutu & { tur: 'tablo'; satirlar: string[][] };
type ResimOgesi = Kutu & { tur: 'resim' } & Resim;
type Oge = Dilim | Tablo | ResimOgesi;
type Sayfa = { ust: number; alt: number; dilimler: Dilim[]; ogeler: Oge[] };

/** Satır sonunda motorun metne almadığı tire. */
const TIRE = '\u00AD';

export const duzMetin = (p: Parca[]) => p.map((x) => x.m).join('');

function parcaEkle(l: Parca[], m: string, k: boolean, i: boolean) {
  const son = l[l.length - 1];
  // Boşluk kendi biçimini taşımasın; yoksa her sözcükte biçim açılıp kapanır.
  if (son && (!m.trim() || (son.k === k && son.i === i))) son.m += m;
  else l.push({ m, k, i });
}

const birlestir = (a: Kutu, b: Kutu): Kutu => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

const ortanca = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;

/** Aynı yatay hizadakileri bir araya, soldan sağa sıralı koyar. */
function satirlara<T extends Kutu>(l: T[]): T[][] {
  const sonuc: { orta: number; boy: number; l: T[] }[] = [];
  for (const g of [...l].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const orta = (g.y0 + g.y1) / 2;
    const son = sonuc[sonuc.length - 1];
    if (son && orta - son.orta < 0.45 * Math.max(son.boy, g.y1 - g.y0)) son.l.push(g);
    else sonuc.push({ orta, boy: g.y1 - g.y0, l: [g] });
  }
  return sonuc.map((s) => s.l.sort((a, b) => a.x0 - b.x0));
}

function dilimle(glifler: Glif[], dikey: Kutu[]): Dilim[] {
  const sonuc: Dilim[] = [];
  for (const satir of satirlara(glifler)) {
    let d: Dilim | null = null;
    let onceki: Glif | null = null;
    let boylar: number[] = [];
    const bitir = () => d && (d.boy = ortanca(boylar));
    for (const g of satir) {
      // Sahte kalın: aynı harf kıl payı kaydırılıp iki kez basılmış.
      if (onceki && onceki.m === g.m && Math.abs(g.x0 - onceki.x0) < 0.15 * g.boy) continue;
      const o: Glif | null = onceki;
      const cizgiVar = o && dikey.some((c) => c.x0 > (o.x0 + o.x1) / 2 && c.x0 < (g.x0 + g.x1) / 2 && c.y0 < g.y1 && c.y1 > g.y0);
      if (!d || !o || g.x0 - o.x1 > 0.95 * Math.max(g.boy, o.boy) || cizgiVar) {
        bitir();
        d = { tur: 'yazi', x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, boy: g.boy, parcalar: [] };
        boylar = [];
        sonuc.push(d);
      } else if (g.ayri || g.x0 - o.x1 > 0.17 * g.boy) parcaEkle(d.parcalar, ' ', g.k, g.i);
      parcaEkle(d.parcalar, g.m, g.k, g.i);
      boylar.push(g.boy);
      Object.assign(d, birlestir(d, g));
      onceki = g;
    }
    bitir();
  }
  return sonuc;
}

/** Çizgilerden tablo ızgaraları: en az iki satır ve iki sütun. */
function izgaralar(cizgiler: Kutu[]) {
  const l = cizgiler.filter((c) => c.x1 - c.x0 > 8 || c.y1 - c.y0 > 8);
  if (l.length > 1500) return []; // teknik çizim; tablo aramak anlamsız
  const kume = l.map((_, i) => i);
  const kok = (i: number): number => (kume[i] === i ? i : (kume[i] = kok(kume[i])));
  for (let i = 0; i < l.length; i++)
    for (let j = i + 1; j < l.length; j++)
      if (l[i].x0 <= l[j].x1 + 2 && l[j].x0 <= l[i].x1 + 2 && l[i].y0 <= l[j].y1 + 2 && l[j].y0 <= l[i].y1 + 2) kume[kok(i)] = kok(j);
  const obek = new Map<number, Kutu[]>();
  l.forEach((c, i) => obek.set(kok(i), [...(obek.get(kok(i)) ?? []), c]));
  const tekil = (v: number[]) => v.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 4);
  return [...obek.values()].flatMap((o) => {
    const k = o.reduce(birlestir);
    const xs = tekil([k.x0, k.x1, ...o.filter((c) => c.x1 - c.x0 < 2).map((c) => c.x0)]);
    const ys = tekil([k.y0, k.y1, ...o.filter((c) => c.y1 - c.y0 < 2).map((c) => c.y0)]);
    return xs.length >= 3 && ys.length >= 3 && xs.length <= 30 ? [{ ...k, xs, ys }] : [];
  });
}

function cizgiTablolari(dilimler: Dilim[], cizgiler: Kutu[]) {
  const tablolar: Tablo[] = [];
  let kalan = dilimler;
  for (const t of izgaralar(cizgiler)) {
    const icte = kalan.filter((d) => (d.x0 + d.x1) / 2 > t.x0 && (d.x0 + d.x1) / 2 < t.x1 && (d.y0 + d.y1) / 2 > t.y0 && (d.y0 + d.y1) / 2 < t.y1);
    const satirlar = Array.from({ length: t.ys.length - 1 }, () => Array.from({ length: t.xs.length - 1 }, () => ''));
    for (const d of [...icte].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)) {
      const s = t.ys.findIndex((y) => y > (d.y0 + d.y1) / 2) - 1;
      const k = t.xs.findIndex((x) => x > (d.x0 + d.x1) / 2) - 1;
      if (satirlar[s]?.[k] === undefined) continue;
      satirlar[s][k] += (satirlar[s][k] ? ' ' : '') + duzMetin(d.parcalar).replaceAll(TIRE, '-');
    }
    const dolu = satirlar.flat().filter(Boolean).length;
    // Izgaralı grafik ya da şema tablo sayılmasın: hücrelerin yeterince dolu olması gerekir.
    if (dolu < 0.4 * satirlar.length * satirlar[0].length) continue;
    tablolar.push({ tur: 'tablo', x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1, satirlar: satirlar.filter((s) => s.some(Boolean)) });
    kalan = kalan.filter((d) => !icte.includes(d));
  }
  return { tablolar, kalan };
}

/** İki (ya da üç) sütunlu düzeni okuma sırasına koyar; sonuç art arda okunacak akışlar. */
function sutunla(ogeler: Oge[], derinlik = 0): Oge[][] {
  if (!ogeler.length) return [];
  const sol = Math.min(...ogeler.map((o) => o.x0));
  const en = Math.max(...ogeler.map((o) => o.x1)) - sol;
  const duzyazi = (l: Oge[]) => {
    const d = l.filter((o): o is Dilim => o.tur === 'yazi' && o.x1 - o.x0 > 0.2 * en);
    return d.length >= 3 && ortanca(d.map((x) => duzMetin(x.parcalar).length)) >= 18 ? d.length : 0;
  };
  let oluk = 0;
  let puan = 0;
  if (derinlik < 2)
    for (const o of ogeler) {
      const x = o.x0 - 3;
      if (o.tur !== 'yazi' || x < sol + 0.25 * en || x > sol + 0.75 * en) continue;
      const solda = ogeler.filter((p) => p.x1 <= x);
      const sagda = ogeler.filter((p) => p.x0 >= x);
      const gecen = ogeler.length - solda.length - sagda.length;
      const s = duzyazi(solda);
      const g = duzyazi(sagda);
      if (s && g && gecen <= 0.5 * ogeler.length && s + g - gecen > puan) [oluk, puan] = [x, s + g - gecen];
    }
  if (!oluk) return [[...ogeler].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0)];
  // Sütunları boydan boya geçen öğeler sayfayı bantlara böler.
  const sonuc: Oge[][] = [];
  let bant: Oge[] = [];
  let gecenler: Oge[] = [];
  const bosalt = () => {
    sonuc.push(...sutunla(bant.filter((o) => o.x1 <= oluk), derinlik + 1), ...sutunla(bant.filter((o) => o.x0 >= oluk), derinlik + 1));
    bant = [];
  };
  for (const o of [...ogeler].sort((a, b) => a.y0 - b.y0)) {
    if (o.x0 < oluk && o.x1 > oluk) {
      if (bant.length) bosalt();
      gecenler.push(o);
    } else {
      if (gecenler.length) sonuc.push(gecenler);
      gecenler = [];
      bant.push(o);
    }
  }
  if (bant.length) bosalt();
  if (gecenler.length) sonuc.push(gecenler);
  return sonuc;
}

const IMCI = /^([•◦▪▫‣●○■□➢➤►✓\uF0B7\uF0A7\uF0D8]\s*|[–*-]\s+)/;
const SAYILI = /^(\(?(\d{1,3}|[a-zçğıöşü]|[ivx]{2,4})[.)])\s+/i;

function ekle(a: Dilim, b: Dilim): Dilim {
  const parcalar = a.parcalar.map((p) => ({ ...p }));
  parcaEkle(parcalar, ' ', false, false);
  for (const p of b.parcalar) parcaEkle(parcalar, p.m, p.k, p.i);
  return { ...a, ...birlestir(a, b), boy: duzMetin(a.parcalar).length >= duzMetin(b.parcalar).length ? a.boy : b.boy, parcalar };
}

/** Akıştaki yazılardan hizalı sütunlu olanları tabloya, kalanı düz satıra çevirir. */
function satirKur(akis: Oge[]): Oge[] {
  const satirlar = satirlara(akis.filter((o): o is Dilim => o.tur === 'yazi')).map((l) => {
    // Madde imi ya da numarası metinden uzakta durabilir; ayrı hücre sayılmasın.
    const ilk = duzMetin(l[0].parcalar) + ' ';
    if (l.length > 1 && ilk.length <= 5 && (IMCI.test(ilk) || SAYILI.test(ilk))) l.splice(0, 2, ekle(l[0], l[1]));
    return l;
  });
  const sonuc: Oge[] = akis.filter((o) => o.tur !== 'yazi');
  for (let i = 0; i < satirlar.length; ) {
    let sutunlar: Kutu[] = [];
    let j = i;
    let cok = 0;
    for (; j < satirlar.length; j++) {
      const l = satirlar[j];
      if (j > i && l[0].y0 - satirlar[j - 1][0].y1 > 1.6 * l[0].boy) break;
      if (l.length < 2 && (j === i || (satirlar[j + 1]?.length ?? 0) < 2)) break;
      const yeni = [...sutunlar];
      for (const d of l) {
        const c = yeni.filter((s) => d.x0 < s.x1 + 3 && d.x1 > s.x0 - 3);
        for (const s of c) yeni.splice(yeni.indexOf(s), 1);
        yeni.push(c.reduce<Kutu>(birlestir, d));
      }
      // Sütunları birbirine katan satır (tam genişlik paragraf) tabloyu bitirir.
      if (j > i && (yeni.length < 2 || yeni.length < sutunlar.length)) break;
      if (l.length > 1) cok++;
      sutunlar = yeni;
    }
    if (cok >= 2 && sutunlar.length >= 2) {
      sutunlar.sort((a, b) => a.x0 - b.x0);
      const blok = satirlar.slice(i, j);
      sonuc.push({
        tur: 'tablo',
        ...blok.flat().reduce<Kutu>(birlestir, blok[0][0]),
        satirlar: blok.map((l) =>
          sutunlar.map((s) => l.filter((d) => d.x0 < s.x1 && d.x1 > s.x0).map((d) => duzMetin(d.parcalar).replaceAll(TIRE, '-')).join(' ')),
        ),
      });
      i = j;
    } else {
      sonuc.push(satirlar[i].reduce(ekle));
      i++;
    }
  }
  return sonuc.sort((a, b) => a.y0 - b.y0);
}

/** Satır sonu: tireyle bölünmüş sözcüğü birleştirir, değilse araya boşluk koyar. */
function devam(on: Parca[], arka: Parca[]) {
  const son = on[on.length - 1];
  const kucuk = /^\p{Ll}/u.test(duzMetin(arka));
  if (son.m.endsWith(TIRE)) son.m = son.m.slice(0, -1) + (kucuk ? '' : '-');
  else if (kucuk && /\p{L}-$/u.test(son.m)) son.m = son.m.slice(0, -1);
  else if (!/[-/]$/.test(son.m)) parcaEkle(on, ' ', false, false);
  for (const p of arka) parcaEkle(on, p.m, p.k, p.i);
}

type Ham = Exclude<Blok, { tur: 'baslik' }> | { tur: 'baslikHam'; boy: number; parcalar: Parca[] };
type Yazili = Extract<Ham, { parcalar: Parca[] }>;

const bastanKes = (l: Parca[], n: number) => {
  const sonuc = l.map((p) => ({ ...p }));
  while (n > 0 && sonuc.length) {
    const k = Math.min(n, sonuc[0].m.length);
    sonuc[0].m = sonuc[0].m.slice(k);
    n -= k;
    if (!sonuc[0].m) sonuc.shift();
  }
  return sonuc;
};

function paragrafla(akis: Oge[], govde: number): Ham[] {
  const sag = Math.max(0, ...akis.filter((o) => o.tur === 'yazi').map((s) => s.x1));
  const sonuc: Ham[] = [];
  let acik: { blok: Yazili; son: Dilim; imX: number } | null = null;
  let listeX = Infinity;
  const yeni = (blok: Yazili, son: Dilim) => {
    sonuc.push(blok);
    acik = { blok, son, imX: son.x0 };
  };
  for (const o of akis) {
    if (o.tur !== 'yazi') {
      sonuc.push(o.tur === 'tablo' ? { tur: 'tablo', satirlar: o.satirlar } : { tur: 'resim', veri: o.veri, uzanti: o.uzanti, en: o.en, boy: o.boy, sayfa: o.sayfa });
      acik = null;
      continue;
    }
    const a = acik as { blok: Yazili; son: Dilim; imX: number } | null;
    const metin = duzMetin(o.parcalar);
    const kalin = o.parcalar.every((p) => p.k || !p.m.trim());
    const yakin = !!a && o.y1 > a.son.y1 && o.y1 - a.son.y1 < 1.75 * o.boy && Math.abs(o.boy - a.son.boy) < 0.12 * o.boy;
    const kalinParagraf = yakin && a!.blok.tur !== 'baslikHam' && a!.blok.parcalar.some((p) => p.k);
    const baslik =
      (o.boy >= govde * 1.15 && metin.length < 200) ||
      (kalin && !kalinParagraf && o.boy >= govde * 0.97 && metin.length < 90 && !/[.,;:]$/.test(metin) && /\p{L}/u.test(metin));
    if (baslik) {
      listeX = Infinity;
      if (yakin && a!.blok.tur === 'baslikHam') {
        devam(a!.blok.parcalar, o.parcalar);
        a!.son = o;
      } else yeni({ tur: 'baslikHam', boy: o.boy, parcalar: o.parcalar.map((p) => ({ ...p })) }, o);
      continue;
    }
    const im = IMCI.exec(metin) ?? SAYILI.exec(metin);
    if (im) {
      const parcalar = bastanKes(o.parcalar, im[0].length);
      if (!parcalar.length) continue;
      listeX = Math.min(listeX, o.x0);
      const sirali = !IMCI.test(metin);
      const duzey = Math.min(2, Math.max(0, Math.floor((o.x0 - listeX + 0.4 * o.boy) / (1.5 * o.boy))));
      yeni({ tur: 'madde', sirali, duzey, isaret: sirali ? im[2] : '•', parcalar }, o);
      continue;
    }
    const surer =
      yakin &&
      a!.blok.tur !== 'baslikHam' &&
      (a!.blok.tur === 'madde'
        ? o.x0 > a!.imX + 0.4 * o.boy
        : // Kısa biten cümle ya da girintili satır yeni paragraftır.
          !(/[.!?:]$/.test(duzMetin(a!.son.parcalar)) && (a!.son.x1 < sag - 4 * o.boy || o.x0 > a!.son.x0 + 1.2 * o.boy)));
    if (surer) {
      devam(a!.blok.parcalar, o.parcalar);
      a!.son = o;
    } else {
      listeX = Infinity;
      yeni({ tur: 'paragraf', parcalar: o.parcalar.map((p) => ({ ...p })) }, o);
    }
  }
  return sonuc;
}

const SAYFA_NO = /^[\s\-–—|.]*(sayfa|page|s\.)?\s*(\d{1,4}|[ivxl]{1,7})(\s*(\/|\||of)\s*\d{1,4})?[\s\-–—|.]*$/i;

/** Tekrarlanan üst ve alt bilgiyle (yazı ve logo) sayfa numaralarını ayıklar. */
function kenarAyikla(sayfalar: Sayfa[]) {
  const kenarda = (s: Sayfa, d: Kutu) => d.y1 < s.ust + 0.11 * (s.alt - s.ust) || d.y0 > s.alt - 0.11 * (s.alt - s.ust);
  const anahtar = (d: Dilim) => duzMetin(d.parcalar).replace(/\d+/g, '#').toLocaleLowerCase('tr');
  const logo = (o: Oge) => (o.tur === 'resim' ? `resim ${Math.round(o.en)}x${Math.round(o.boy)} ${Math.round(o.x0)},${Math.round(o.y0)}` : '');
  const say = new Map<string, number>();
  for (const s of sayfalar)
    for (const a of new Set([...s.dilimler.filter((d) => kenarda(s, d)).map(anahtar), ...s.ogeler.filter((o) => kenarda(s, o)).map(logo)]))
      if (a) say.set(a, (say.get(a) ?? 0) + 1);
  const esik = Math.max(2, Math.min(3, Math.ceil(sayfalar.length / 2)));
  for (const s of sayfalar) s.dilimler = s.dilimler.filter((d) => !(kenarda(s, d) && (SAYFA_NO.test(duzMetin(d.parcalar)) || say.get(anahtar(d))! >= esik)));
  for (const s of sayfalar) s.ogeler = s.ogeler.filter((o) => !(o.tur === 'resim' && kenarda(s, o) && say.get(logo(o))! >= esik));
}

export async function motorAc(b: Baglam) {
  return motor.open({ kind: 'bytes', bytes: await b.veri() }, b.dosya.sifre ? { password: b.dosya.sifre } : undefined);
}

type Acik = Awaited<ReturnType<typeof motorAc>>;
type SayfaBilgisi = Awaited<ReturnType<Acik['pages']['list']>>['pages'][number];

async function sayfaOku(d: Acik, bilgi: SayfaBilgisi, icerik: Icerik | null, no: number, ham: ((r: ResimYeri) => Uint8Array | null) | null) {
  const p = d.page(bilgi.ref);
  const [anlik, duzen] = await Promise.all([p.text.get(), p.text.layout()]);
  // Sayfanın çoğu yazısı yan duruyorsa her şeyi düz hâle çevirerek okuruz.
  const donus = (r: (typeof duzen.runs)[number]) => Math.round('rotation' in r ? r.rotation : 0) % 360;
  const agirlik = new Map<number, number>();
  for (const r of duzen.runs) agirlik.set(donus(r), (agirlik.get(donus(r)) ?? 0) + r.glyphs.length);
  const aci = [...agirlik].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const c = Math.cos((aci * Math.PI) / 180);
  const s = Math.sin((aci * Math.PI) / 180);
  const duzelt = (k: Kutu): Kutu => {
    if (!aci) return k;
    const n = [[k.x0, k.y0], [k.x1, k.y0], [k.x0, k.y1], [k.x1, k.y1]];
    const xs = n.map(([x, y]) => x * c + y * s);
    const ys = n.map(([x, y]) => -x * s + y * c);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  };
  const kirp = bilgi.pdfCropBox;
  const sayfaya = (k: Kutu): Kutu => duzelt({ x0: k.x0 - kirp.left, x1: k.x1 - kirp.left, y0: kirp.top - k.y1, y1: kirp.top - k.y0 });

  // Yazı parçaları taban çizgisine göre kovalanır.
  const kova = new Map<number, (Kutu & { boy: number; kalin: boolean; italik: boolean })[]>();
  for (const y of icerik?.yazilar ?? []) {
    const k = { ...y, ...sayfaya(y) };
    const i = Math.round(k.y1 / 8);
    const l = kova.get(i);
    if (l) l.push(k);
    else kova.set(i, [k]);
  }
  const bicim = (g: Kutu) => {
    const x = (g.x0 + g.x1) / 2;
    const h = g.y1 - g.y0;
    // Parçalar taşarsa (genişliği bilinmeyen yazı tipi) harfe en yakın yerden başlayan geçerlidir.
    let en: (Kutu & { boy: number; kalin: boolean; italik: boolean }) | undefined;
    for (let i = Math.round((g.y0 + 0.4 * h) / 8); i <= Math.round((g.y1 + 1) / 8); i++)
      for (const k of kova.get(i) ?? [])
        if (x >= k.x0 - 0.5 && x <= k.x1 + 0.5 && k.y1 > g.y0 + 0.4 * h && k.y1 < g.y1 + 1 && (!en || k.x0 >= en.x0)) en = k;
    return en;
  };

  const glifler: Glif[] = [];
  let ayri = false;
  for (const r of duzen.runs) {
    if (donus(r) !== aci) continue;
    r.glyphs.forEach((g, i) => {
      const n = r.start + i;
      const m = anlik.text.slice(boundaryTextOffset(anlik, n), boundaryTextOffset(anlik, n + 1));
      if (g.space || (m && !m.trim())) return void (ayri = true);
      if (g.empty) return;
      let xs: number[];
      let ys: number[];
      if ('rotation' in r) {
        const q = duzen.charQuad(n)!;
        const k = [q.upperLeft, q.upperRight, q.lowerLeft, q.lowerRight];
        xs = k.map((v) => v.x);
        ys = k.map((v) => v.y);
      } else {
        const l = g.loose as { x: number; y: number; width: number; height: number };
        xs = [l.x, l.x + l.width];
        ys = [l.y, l.y + l.height];
      }
      const k = duzelt({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      const b = bicim(k);
      const harf = m.replace(/[\u0000-\u001f\ufffe]/g, '') || TIRE;
      glifler.push({ ...k, m: harf, boy: b?.boy || (k.y1 - k.y0) / 1.15, k: b?.kalin ?? false, i: b?.italik ?? false, ayri });
      ayri = false;
    });
  }

  const cizgiler = (icerik?.cizgiler ?? []).map(sayfaya);
  const dilimler = dilimle(glifler, cizgiler.filter((k) => k.x1 - k.x0 < 2 && k.y1 - k.y0 > 8));
  const { tablolar, kalan } = cizgiTablolari(dilimler, cizgiler);
  const { width, height } = bilgi.size;
  const cerceve = duzelt({ x0: 0, y0: 0, x1: width, y1: height });
  const sayfa: Sayfa = { ust: cerceve.y0, alt: cerceve.y1, dilimler: kalan, ogeler: tablolar };

  if (ham && icerik) {
    for (const r of icerik.resimler) {
      const x0 = Math.max(0, r.kutu.x0 - kirp.left);
      const y0 = Math.max(0, kirp.top - r.kutu.y1);
      const en = Math.min(width, r.kutu.x1 - kirp.left) - x0;
      const boy = Math.min(height, kirp.top - r.kutu.y0) - y0;
      // Küçük simgeler ve yazının arkasındaki tam sayfa zemin alınmaz.
      if (en < 40 || boy < 40 || (en * boy > 0.85 * width * height && glifler.length)) continue;
      // Sayfaya olduğu gibi konmuş JPEG aynen alınır; gerisi sayfanın o bölgesi çizilerek.
      const tam = en > 0.98 * r.en && boy > 0.98 * r.boy;
      let veri = tam ? ham(r) : null;
      const uzanti = veri ? 'jpg' : 'png';
      if (!veri) {
        const im = await p.render.image({ target: { kind: 'rect', rect: { x: x0, y: y0, width: en, height: boy } }, viewport: { kind: 'scale', scale: 2 } });
        veri = new Uint8Array(await (await im.blob()).arrayBuffer());
      }
      sayfa.ogeler.push({ tur: 'resim', ...duzelt({ x0, y0, x1: x0 + en, y1: y0 + boy }), veri, uzanti, en, boy, sayfa: no });
    }
  }
  return { sayfa, harf: glifler.length };
}

/** Kalın ve italik parçaların uçlarındaki boşluk biçimin dışında kalır. */
function kirp(parcalar: Parca[]) {
  const sonuc: Parca[] = [];
  for (const { m, k, i } of parcalar) {
    const [, on, orta, son] = /^(\s*)(.*?)(\s*)$/s.exec(m)!;
    if (on) parcaEkle(sonuc, on, false, false);
    if (orta) parcaEkle(sonuc, orta, k, i);
    // Ayrı parça olarak eklenir; parcaEkle boşluğu biçimli parçaya yapıştırırdı.
    if (son) sonuc.push({ m: son, k: false, i: false });
  }
  return sonuc;
}

/** Seçilen sayfaların yapısı. `metinsiz`: içinde hiç yazı olmayan sayfa sayısı. */
export async function yapiCikar(b: Baglam, nolar: number[], o: { resim: boolean; ilerle: Ilerle; iptal: AbortSignal }) {
  const d = await motorAc(b);
  try {
    let lib: PDFDocument | null = null;
    try {
      lib = await pdfLibAc(b);
    } catch (h) {
      console.warn('biçim bilgisi okunamadı', h);
    }
    const tipler = new Map();
    const { pages } = await d.pages.list();
    const sayfalar: Sayfa[] = [];
    let metinsiz = 0;
    for (const [i, no] of nolar.entries()) {
      o.iptal.throwIfAborted();
      o.ilerle(i, nolar.length);
      let icerik: Icerik | null = null;
      try {
        if (lib) icerik = icerikOku(lib.getPage(no - 1), tipler);
      } catch (h) {
        console.warn('sayfa içeriği okunamadı', no, h);
      }
      const doc = lib;
      const { sayfa, harf } = await sayfaOku(d, pages[no - 1], icerik, no, o.resim && doc ? (r) => jpegHam(doc.context, r) : null);
      if (!harf) metinsiz++;
      sayfalar.push(sayfa);
      await new Promise((r) => setTimeout(r));
    }
    o.iptal.throwIfAborted();
    o.ilerle(nolar.length, nolar.length);
    if (metinsiz === nolar.length) throw 'Bu sayfalar taranmış, içinde metin yok.';
    return { bloklar: kur(sayfalar), metinsiz };
  } finally {
    await d.close();
  }
}

function kur(sayfalar: Sayfa[]): Blok[] {
  kenarAyikla(sayfalar);
  const boylar = new Map<number, number>();
  for (const s of sayfalar)
    for (const d of s.dilimler) {
      const b = Math.round(d.boy * 2) / 2;
      boylar.set(b, (boylar.get(b) ?? 0) + duzMetin(d.parcalar).length);
    }
  const govde = [...boylar].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;

  const ham: Ham[] = [];
  for (const s of sayfalar)
    for (const akis of sutunla([...s.dilimler, ...s.ogeler])) {
      const yeni = paragrafla(satirKur(akis), govde);
      // Sütun ya da sayfa sonunda yarım kalan paragraf sürer.
      const once = ham[ham.length - 1];
      const ilk = yeni[0];
      if (once && ilk?.tur === 'paragraf' && (once.tur === 'paragraf' || once.tur === 'madde') && !/[.!?:]$/.test(duzMetin(once.parcalar)) && /^\p{Ll}/u.test(duzMetin(ilk.parcalar))) {
        devam(once.parcalar, ilk.parcalar);
        yeni.shift();
      }
      ham.push(...yeni);
    }

  const basliklar = [...new Set(ham.flatMap((h) => (h.tur === 'baslikHam' && h.boy >= govde * 1.15 ? [Math.round(h.boy)] : [])))].sort((a, b) => b - a);
  return ham.map((h): Blok => {
    if ('parcalar' in h) {
      for (const p of h.parcalar) p.m = p.m.replaceAll(TIRE, '-');
      h.parcalar = kirp(h.parcalar);
    }
    if (h.tur !== 'baslikHam') return h;
    const i = basliklar.indexOf(Math.round(h.boy));
    const duzey = Math.min(3, (i < 0 ? basliklar.length : i) + 1) as 1 | 2 | 3;
    return { tur: 'baslik', duzey, parcalar: h.parcalar.map((p) => ({ ...p, k: false })) };
  });
}
