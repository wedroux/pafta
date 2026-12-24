// Sayfadaki yazıyı satır parçalarına ayırır ve bir satırı, içerik akışının geri kalanına dokunmadan yeniden yazar.
import { decodePDFRawStream, PDFArray, PDFDict, PDFName, PDFRawStream, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import { icerikOku, type Akis, type Cizgi, type Gosterim } from '../cikti/icerik';

const N = (s: string) => PDFName.of(s);
const YOK = '\ufffd';

/** Akışta gösterilen bir harf. Yerler kullanıcı uzayında: `u` satır boyunca, `v` satıra dik. */
export type Glif = { g: number; kod: number; u: number; en: number; v: number; boy: number; uni: string };
/** Satırdaki bir öğe; `glif` yoksa iki harf arasında bırakılmış boşluktur. */
type Oge = { glif: Glif | null; uni: string; u: number; en: number };
export type Satir = {
  metin: string;
  ogeler: Oge[];
  /** Satır yönü (birim vektör). */
  yon: [number, number];
  u0: number;
  u1: number;
  v: number;
  boy: number;
  /** Metin değişince sabit kalan yer: 0 sol, 0.5 orta, 1 sağ. */
  yasla: 0 | 0.5 | 1;
  /** İki yana yaslı paragraf satırı: metin değişince sözcük araları açılıp kapanır, sağ kenar tutar. */
  yasli: boolean;
  /** Sağında başka bir yazıya ya da sayfa kenarına kadar olan yer. */
  sinir: number;
};
/** Yazı tipi sırasına göre, dosyanın kendisinin söylemediği harfler (motorun okuduğu). */
export type EkHarita = Map<number, string>[];
export type Tipi = { font: PDFDict; ad: string; iki: boolean; kalin: boolean; italik: boolean; en: (k: number) => number; harita: Map<number, string>; gorulen: Map<string, number>; uygun: boolean };
export type Model = { sayfa: PDFPage; gosterimler: Gosterim[]; tipler: Tipi[]; tipNo: number[]; glifler: Glif[]; satirlar: Satir[] };

const latin1 = (b: Uint8Array) => {
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return s;
};

/** Yazı tipinin kendi ToUnicode tablosu: kod → harf. */
function toUnicode(f: PDFDict): Map<number, string> {
  const l = new Map<number, string>();
  const o = f.context.lookup(f.get(N('ToUnicode')));
  if (!(o instanceof PDFRawStream)) return l;
  const s = latin1(decodePDFRawStream(o).decode());
  const yazi = (h: string) => {
    const t = h.replace(/\s/g, '');
    let r = '';
    for (let i = 0; i + 4 <= t.length; i += 4) r += String.fromCharCode(parseInt(t.slice(i, i + 4), 16));
    return t.length === 2 ? String.fromCharCode(parseInt(t, 16)) : r;
  };
  const koy = (k: number, u: string) => u && !/[\0\ufffd]/.test(u) && l.set(k, u);
  for (const m of s.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const c of m[1].matchAll(/<([^>]*)>\s*<([^>]*)>/g)) koy(parseInt(c[1].replace(/\s/g, ''), 16), yazi(c[2]));
  for (const m of s.matchAll(/beginbfrange([\s\S]*?)endbfrange/g))
    for (const c of m[1].matchAll(/<([^>]*)>\s*<([^>]*)>\s*(?:<([^>]*)>|\[([^\]]*)\])/g)) {
      const [a, b] = [parseInt(c[1].replace(/\s/g, ''), 16), parseInt(c[2].replace(/\s/g, ''), 16)];
      if (c[4] !== undefined) [...c[4].matchAll(/<([^>]*)>/g)].forEach((x, i) => a + i <= b && koy(a + i, yazi(x[1])));
      else {
        const u = yazi(c[3]);
        for (let k = a; u && k <= b && k < a + 65536; k++) koy(k, u.slice(0, -1) + String.fromCharCode(u.charCodeAt(u.length - 1) + k - a));
      }
    }
  return l;
}

const sadele = (u: string) => u.normalize('NFC').replace(/[\u00a0\u2000-\u200a\u202f\t\r\n]/g, ' ').replace(/\u00ad/g, '-');
const SAGDAN = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

/** Genişliği dosyada olmayan ve bilinmeyen yazı, iki baytlı ama düz sıralı olmayan kodlama: satır yeri hesaplanamaz. */
function uygunMu(f: PDFDict, iki: boolean) {
  const bak = (a: string) => f.context.lookup(f.get(N(a)));
  if (iki) return bak('Encoding') === N('Identity-H');
  return bak('Widths') instanceof PDFArray || /helvetica|arial|times|courier/i.test(String(bak('BaseFont')));
}

const uzunluk = (x: number, y: number) => Math.hypot(x, y);
const icCarpim = (a: [number, number], x: number, y: number) => a[0] * x + a[1] * y;

/** Gösterimin satır yönü ve yazı uzayının bu yöndeki ölçeği (işaretli). */
function eksen(g: Gosterim) {
  const isaret = Math.sign(g.boy * g.th) || 1;
  const o = uzunluk(g.m[0], g.m[1]);
  return { yon: [(g.m[0] / o) * isaret, (g.m[1] / o) * isaret] as [number, number], olcek: o * isaret, u0: 0 };
}

export function coz(sayfa: PDFPage, ek?: EkHarita): Model {
  const gosterimler: Gosterim[] = [];
  const { cizgiler } = icerikOku(sayfa, new Map(), (g) => gosterimler.push(g));
  const tipler: Tipi[] = [];
  const sira = new Map<PDFDict, number>();
  const tipNo = gosterimler.map((g) => {
    let i = sira.get(g.font);
    if (i === undefined) {
      sira.set(g.font, (i = tipler.length));
      const { iki, kalin, italik, en } = g.tip;
      const harita = toUnicode(g.font);
      for (const [k, u] of ek?.[i] ?? []) if (!harita.has(k)) harita.set(k, u);
      if (!iki && !harita.has(32)) harita.set(32, ' ');
      tipler.push({ font: g.font, ad: String(g.font.context.lookup(g.font.get(N('BaseFont'))) ?? '').slice(1), iki, kalin, italik, en, harita, gorulen: new Map(), uygun: uygunMu(g.font, iki) });
    }
    return i;
  });

  const glifler: Glif[] = [];
  gosterimler.forEach((g, i) => {
    const t = tipler[tipNo[i]];
    const { yon, olcek } = eksen(g);
    const kutu = uzunluk(g.m[2], g.m[3]) * Math.abs(g.boy);
    if (!t.uygun || g.tr === 3 || g.tr === 7 || !kutu || !Number.isFinite(olcek) || !olcek || !g.th) return;
    const u0 = icCarpim(yon, g.m[4], g.m[5]);
    const v = icCarpim([-yon[1], yon[0]], g.m[4], g.m[5]);
    let x = 0;
    for (const p of g.parcalar) {
      if (typeof p === 'number') x -= (p / 1000) * g.boy * g.th;
      else if (p && typeof p === 'object' && 's' in p)
        for (let k = 0; k < p.s.length; k += t.iki ? 2 : 1) {
          const kod = t.iki ? (p.s[k] << 8) | p.s[k + 1] : p.s[k];
          const en = ilerleme(g, t, kod);
          const uni = sadele(t.harita.get(kod) ?? YOK);
          if (uni !== YOK && !t.gorulen.has(uni)) t.gorulen.set(uni, kod);
          glifler.push({ g: i, kod, u: u0 + x * olcek, en: en * olcek, v, boy: kutu, uni });
          x += en;
        }
    }
  });
  const model: Model = { sayfa, gosterimler, tipler, tipNo, glifler, satirlar: [] };
  model.satirlar = satirla(model, cizgiler);
  return model;
}

const ilerleme = (g: Gosterim, t: Tipi, kod: number) => ((t.en(kod) / 1000) * g.boy + g.tc + (!t.iki && kod === 32 ? g.tw : 0)) * g.th;

function satirla(m: Model, cizgiler: Cizgi[]): Satir[] {
  type Hat = { yon: [number, number]; v: number; boy: number; l: Glif[] };
  const hatlar: Hat[] = [];
  const obek = new Map<number, Glif[]>();
  for (const g of m.glifler) (obek.get(g.g) ?? obek.set(g.g, []).get(g.g)!).push(g);
  // Büyük yazı önce: üs ve indis, yanındaki satıra katılsın.
  for (const [i, l] of [...obek].sort((a, b) => b[1][0].boy - a[1][0].boy || a[0] - b[0])) {
    const { yon } = eksen(m.gosterimler[i]);
    const { v, boy } = l[0];
    let hat: Hat | undefined;
    for (const h of hatlar)
      if (icCarpim(h.yon, ...yon) > 0.9999 && Math.abs(h.v - v) < 0.5 * h.boy && (!hat || Math.abs(h.v - v) < Math.abs(hat.v - v))) {
        // Yan sütunda biraz kaymış bir satıra değil, gerçekten yanındakine katıl.
        const yakin = Math.abs(h.v - v) < 0.08 * h.boy || h.l.some((g) => Math.abs(g.u - l[l.length - 1].u) < 3 * h.boy || Math.abs(g.u + g.en - l[0].u) < h.boy);
        if (yakin) hat = h;
      }
    if (hat) hat.l.push(...l);
    else hatlar.push({ yon, v, boy, l: [...l] });
  }

  const dik = cizgiler.filter((c) => c.x1 - c.x0 < 1.2 && c.y1 - c.y0 > 4);
  const satirlar: (Satir & { hat: number })[] = [];
  for (const [no, h] of hatlar.entries()) {
    h.l.sort((a, b) => a.u - b.u || a.g - b.g);
    let ogeler: Oge[] = [];
    let cift = false;
    const bitir = () => {
      while (ogeler.length && !ogeler[0].uni.trim()) ogeler.shift();
      while (ogeler.length && !ogeler.at(-1)!.uni.trim()) ogeler.pop();
      const metin = ogeler.map((o) => o.uni).join('');
      // Yaslı satırda boşluğun payı ardındaki kayda yazılır; boşluğun kendisine sayılır ki sonraki harf silinince kaybolmasın.
      ogeler.forEach((o, i) => o.uni === ' ' && (o.en = ogeler[i + 1].u - o.u));
      const bilinmeyen = ogeler.filter((o) => o.uni === YOK).length;
      if (ogeler.length && !cift && !SAGDAN.test(metin) && bilinmeyen <= ogeler.length / 4) {
        const son = ogeler.at(-1)!;
        const ana = ogeler.reduce((a, o) => (o.glif && o.glif.boy > a.boy ? o.glif : a), ogeler[0].glif!);
        satirlar.push({ hat: no, metin, ogeler, yon: h.yon, u0: ogeler[0].u, u1: son.u + son.en, v: ana.v, boy: ana.boy, yasla: 0, yasli: false, sinir: Infinity });
      }
      ogeler = [];
      cift = false;
    };
    let once: Glif | null = null;
    for (const g of h.l) {
      if (once) {
        const bosluk = g.u - (once.u + once.en);
        const boy = Math.max(once.boy, g.boy);
        const u = [once.u + once.en, g.u];
        const cizgiVar = Math.abs(h.yon[1]) < 0.01 && h.yon[0] > 0 && dik.some((c) => c.x0 > u[0] - 1 && c.x1 < u[1] + 1 && c.y0 < g.v + g.boy * 0.3 && c.y1 > g.v + g.boy * 0.3);
        if (bosluk > 0.8 * boy || cizgiVar) bitir();
        // Aynı harf üst üste iki kez basılmış (sahte kalın, gölge): tek satır gibi düzeltilemez.
        else if (g.g !== once.g && g.uni === once.uni && g.uni.trim() && Math.abs(g.u - once.u) < 0.15 * boy) cift = true;
        else if (bosluk > 0.12 * boy && once.uni !== ' ' && g.uni !== ' ' && ogeler.length) ogeler.push({ glif: null, uni: ' ', u: u[0], en: bosluk });
      }
      ogeler.push({ glif: g, uni: g.uni, u: g.u, en: g.en });
      once = g;
    }
    bitir();
  }

  const kutu = m.sayfa.getCropBox();
  for (const s of satirlar) {
    for (const o of satirlar) if (o.hat === s.hat && o.u0 > s.u1 - 0.01) s.sinir = Math.min(s.sinir, o.u0 - 0.2 * s.boy);
    const duz = s.yon[0] > 0.9999;
    if (!duz) continue;
    s.sinir = Math.min(s.sinir, kutu.x + kutu.width - 2);
    // Ortalanmış başlık ortada, sağa dayalı sayı sağda kalsın. Solu paylaşılan satır soldan yazılmıştır.
    const say = (f: (x: Satir) => number) => satirlar.filter((o) => o !== s && o.yon[0] > 0.9999 && Math.abs(f(o) - f(s)) < 1).length;
    if (s.u1 - s.u0 > 15 * s.boy && s.metin.split(' ').length > 3 && say((x) => x.u1)) {
      s.yasli = true;
      s.sinir = Math.min(s.sinir, s.u1 + 1);
    }
    if (s.u1 - s.u0 > 0.6 * kutu.width || say((x) => x.u0)) continue;
    if (Math.abs((s.u0 + s.u1) / 2 - (kutu.x + kutu.width / 2)) < 2) s.yasla = 0.5;
    else if (s.u1 - s.u0 < 0.2 * kutu.width && /\d/.test(s.metin) && say((x) => x.u1) > 1) s.yasla = 1;
  }
  return satirlar.sort((a, b) => a.hat - b.hat || a.u0 - b.u0);
}

/** Satırın kutusu, kullanıcı uzayında dört köşe. */
export function koseler(s: Pick<Satir, 'yon' | 'v' | 'boy'>, u0: number, u1: number): [number, number][] {
  const [c, d] = s.yon;
  const n = (u: number, v: number): [number, number] => [u * c - v * d, u * d + v * c];
  return [n(u0, s.v - 0.28 * s.boy), n(u1, s.v - 0.28 * s.boy), n(u1, s.v + 0.95 * s.boy), n(u0, s.v + 0.95 * s.boy)];
}

/** Bir harfin satırın yazı tipindeki kodu; tipte yoksa null. */
export type KodBul = (tip: number, harf: string) => number | null;
export type YedekAl = (tip: Tipi) => { font: PDFFont; var: (harf: string) => boolean };
export type Degisen = { satir: number; metin: string };

type Yeni = { g: number; kod: number | null; harf: string; u: number };
type Yer = { glif: Glif; u: number } | Yeni;

/** En uzun ortak altdizi: eskinin hangi harfi yeninin hangi harfi. */
function esle(a: string[], b: string[]): number[] {
  const r = new Array<number>(a.length).fill(-1);
  let bas = 0;
  while (bas < a.length && bas < b.length && a[bas] === b[bas]) r[bas] = bas++;
  let [x, y] = [a.length, b.length];
  while (x > bas && y > bas && a[x - 1] === b[y - 1]) r[--x] = --y;
  const [n, k] = [x - bas, y - bas];
  const t = Array.from({ length: n + 1 }, () => new Uint16Array(k + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = k - 1; j >= 0; j--) t[i][j] = a[bas + i] === b[bas + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  for (let i = 0, j = 0; i < n && j < k; )
    if (a[bas + i] === b[bas + j]) r[bas + i++] = bas + j++;
    else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  return r;
}

/** Satırın yeni dizilişi: kalan harfler kendi yazı tipi ve arasıyla, yeniler yanındakinin tipiyle. */
function diz(m: Model, s: Satir, metin: string, kodBul: KodBul, yedek: YedekAl) {
  const eski = s.ogeler.flatMap((o, i) => [...o.uni].map((h) => ({ h, i })));
  const yeni = [...metin];
  const es = esle(eski.map((x) => x.h), yeni);
  // Tek harfle basılan "fi" gibi bitişikler ancak bütün parçaları yan yana duruyorsa kalır.
  for (let i = 0; i < eski.length; ) {
    let j = i + 1;
    while (j < eski.length && eski[j].i === eski[i].i) j++;
    if (j - i > 1 && es.slice(i, j).some((x, k) => x < 0 || x !== es[i] + k)) es.fill(-1, i, j);
    i = j;
  }
  const kalan = new Map<number, number>();
  es.forEach((y, i) => y >= 0 && kalan.set(y, eski[i].i));

  const olagan = (o: Oge | undefined) => !!o?.glif && o.glif.boy > 0.85 * s.boy && Math.abs(o.glif.v - s.v) < 0.1 * s.boy;
  const eskiAralar = s.ogeler.filter((o) => o.uni === ' ').map((o) => o.en).sort((a, b) => a - b);
  const arada = eskiAralar[eskiAralar.length >> 1];
  const aralar: number[] = [];
  const sonuc: Yer[] = [];
  let u = s.u0;
  /** Son yazılan eski öğe; -1 satır başı, -2 yeni bir harf. */
  let once = -1;
  /** Eskide sıradaki öğe: atlananlar silinmiş demektir. */
  let sirada = 0;
  for (let j = 0; j < yeni.length; j++) {
    const i = kalan.get(j);
    if (i !== undefined) {
      const o = s.ogeler[i];
      if (once === i) continue;
      const on = s.ogeler[i - 1];
      if (once >= 0 && once === i - 1) u += o.u - (on.u + on.en);
      if (o.uni === ' ') aralar.push(u);
      if (o.glif) sonuc.push({ glif: o.glif, u });
      u += o.en;
      once = i;
      sirada = i + 1;
      continue;
    }
    // Silinen harfin yerine yazılan onun, araya eklenen bir öncekinin yazı tipini alır (üs ve indis hariç).
    let sonrakiKalan = s.ogeler.length;
    for (let k = j + 1; k < yeni.length; k++)
      if (kalan.has(k)) {
        sonrakiKalan = kalan.get(k)!;
        break;
      }
    const silinen = s.ogeler.slice(sirada, sonrakiKalan).find((o) => o.glif && o.uni.trim());
    let yan = silinen;
    for (let k = sirada - 1; !yan && k >= 0; k--) if (olagan(s.ogeler[k]) && s.ogeler[k].uni.trim()) yan = s.ogeler[k];
    yan ??= s.ogeler.slice(sirada).find(olagan) ?? s.ogeler.find((o) => o.glif)!;
    const g = yan.glif!.g;
    const no = m.tipNo[g];
    const harf = yeni[j];
    const gos = m.gosterimler[g];
    const { olcek } = eksen(gos);
    const kod = kodBul(no, harf);
    if (harf === ' ') aralar.push(u);
    if (kod !== null) {
      sonuc.push({ g, kod, harf, u });
      u += (harf === ' ' && arada) || ilerleme(gos, m.tipler[no], kod) * olcek;
    } else if (harf === ' ') u += arada ?? 0.27 * s.boy;
    else {
      const y = yedek(m.tipler[no]);
      if (!y.var(harf)) throw `“${harf}” bu yazıya eklenemiyor.`;
      sonuc.push({ g, kod: null, harf, u });
      u += (y.font.widthOfTextAtSize(harf, 1) * gos.boy + gos.tc) * gos.th * olcek;
    }
    once = -2;
  }
  if (s.yasli && aralar.length) {
    const ek = (s.u1 - u) / aralar.length;
    const yeniAra = (arada ?? 0) + ek;
    if (yeniAra > 0.16 * s.boy && yeniAra < 0.8 * s.boy) {
      for (const y of sonuc) y.u += ek * aralar.filter((a) => a < y.u - 1e-6).length;
      u = s.u1;
    }
  }
  const kay = (s.u1 - s.u0 - (u - s.u0)) * s.yasla;
  for (const y of sonuc) y.u += kay;
  return { yerler: sonuc, u0: s.u0 + kay, u1: u + kay };
}

const sayi = (x: number) => String(+x.toFixed(3));
const on6 = (b: number, hane: number) => b.toString(16).padStart(hane, '0');

/**
 * Değişen satırları yazar. Yalnız o satırları çizen işleçler yenilenir; akıştaki öteki her bayt aynen kalır.
 * Satırların yeni uçlarını ve yeni içeriğe gömülen yazı tiplerini döndürür.
 */
export function yaz(m: Model, degisenler: Degisen[], kodBul: KodBul, yedek: YedekAl) {
  const { context } = m.sayfa.doc;
  const uclar: { satir: number; u0: number; u1: number }[] = [];
  const yerler = new Map<Glif, number>();
  const silinen = new Set<Glif>();
  const eklenen = new Map<number, Yeni[]>();
  for (const d of degisenler) {
    const s = m.satirlar[d.satir];
    const r = diz(m, s, d.metin, kodBul, yedek);
    for (const o of s.ogeler) if (o.glif) silinen.add(o.glif);
    for (const y of r.yerler)
      if ('glif' in y) {
        silinen.delete(y.glif);
        yerler.set(y.glif, y.u);
      } else (eklenen.get(y.g) ?? eklenen.set(y.g, []).get(y.g)!).push(y);
    uclar.push({ satir: d.satir, u0: r.u0, u1: r.u1 });
  }

  const degisim = new Map<Akis, { bas: number; son: number; metin: string }[]>();
  const degistir = (a: Akis, bas: number, son: number, metin: string) => {
    const l = degisim.get(a) ?? degisim.set(a, []).get(a)!;
    if (!l.some((x) => x.bas === bas)) l.push({ bas, son, metin });
  };
  const obek = new Map<number, Glif[]>();
  for (const g of m.glifler) (obek.get(g.g) ?? obek.set(g.g, []).get(g.g)!).push(g);
  for (const [i, l] of obek) {
    const yeniler = eklenen.get(i) ?? [];
    if (!yeniler.length && !l.some((g) => silinen.has(g) || Math.abs((yerler.get(g) ?? g.u) - g.u) > 1e-4)) continue;
    const gos = m.gosterimler[i];
    const t = m.tipler[m.tipNo[i]];
    const { yon, olcek } = eksen(gos);
    const u0 = icCarpim(yon, gos.m[4], gos.m[5]);
    const sirali = [...l.filter((g) => !silinen.has(g)).map((g) => ({ kod: g.kod as number | null, harf: '', u: yerler.get(g) ?? g.u })), ...yeniler].sort((a, b) => a.u - b.u);
    const birim = (gos.boy * gos.th) / 1000;
    let x = 0;
    let cikti = '';
    let dizi = '';
    let on = '';
    const bosalt = () => {
      if (on) dizi += `<${on}>`;
      on = '';
    };
    const git = (hedef: number) => {
      const k = -(hedef - x) / birim;
      if (Math.abs(k) < 0.02) return;
      bosalt();
      dizi += ` ${sayi(k)} `;
      x = hedef;
    };
    const kapat = () => {
      bosalt();
      if (dizi) cikti += `[${dizi}] TJ `;
      dizi = '';
    };
    let yedekte = false;
    for (const y of sirali) {
      if ((y.kod === null) !== yedekte) {
        kapat();
        yedekte = !yedekte;
        cikti += `${yedekte ? yedekAdi(gos, yedek(t).font) : gos.fontAd} ${sayi(gos.boy)} Tf `;
      }
      git((y.u - u0) / olcek);
      if (y.kod !== null) {
        on += on6(y.kod, t.iki ? 4 : 2);
        x += ilerleme(gos, t, y.kod);
      } else {
        const { font } = yedek(t);
        on += font.encodeText(y.harf).asString();
        x += (font.widthOfTextAtSize(y.harf, 1) * gos.boy + gos.tc) * gos.th;
      }
    }
    if (yedekte) {
      kapat();
      cikti += `${gos.fontAd} ${sayi(gos.boy)} Tf `;
    }
    // Yazı imleci eski yerine döner: ardından gelen işleçler kaymaz.
    const son = gos.parcalar.reduce<number>((a, p) => {
      if (typeof p === 'number') return a - p * birim;
      if (!p || typeof p !== 'object' || !('s' in p)) return a;
      for (let k = 0; k < p.s.length; k += t.iki ? 2 : 1) a += ilerleme(gos, t, t.iki ? (p.s[k] << 8) | p.s[k + 1] : p.s[k]);
      return a;
    }, 0);
    git(son);
    kapat();
    const bas = gos.op === "'" ? 'T* ' : gos.op === '"' ? `${gos.a[0]} Tw ${gos.a[1]} Tc T* ` : '';
    degistir(gos.akis, gos.bas, gos.son, bas + cikti.trimEnd());
    for (const k of gos.isaretler) {
      const ham = gos.akis.metin.slice(k.bas, k.son);
      const temiz = ham.replace(/\/ActualText\s*(\((?:\\[\s\S]|[^\\)])*\)|<[0-9a-fA-F\s]*>)/, '');
      if (temiz !== ham) degistir(gos.akis, k.bas, k.son, temiz);
    }
  }

  // İçteki formdan sayfaya doğru: değişen form kopyalanır ki aynı formu çizen başka sayfalar etkilenmesin.
  const derinlik = (a: Akis): number => (a.ust ? 1 + derinlik(a.ust.akis) : 0);
  let formDegisti = false;
  while (degisim.size) {
    const [a, l] = [...degisim].sort((x, y) => derinlik(y[0]) - derinlik(x[0]))[0];
    degisim.delete(a);
    let metin = a.metin;
    for (const d of l.sort((x, y) => y.bas - x.bas)) metin = `${metin.slice(0, d.bas)}${d.metin}${metin.slice(d.son)}`;
    const veri = Uint8Array.from(metin, (c) => c.charCodeAt(0));
    if (!a.ust) {
      m.sayfa.node.set(N('Contents'), context.register(context.flateStream(veri)));
      continue;
    }
    const { akis, bas, son, form } = a.ust;
    const kopya = context.flateStream(veri);
    for (const [k, v] of form.dict.entries()) if (![N('Filter'), N('DecodeParms'), N('Length')].includes(k)) kopya.dict.set(k, v);
    const x = akis.kaynak!.lookup(N('XObject'), PDFDict);
    const ad = bosAd(x, 'PaftaX');
    x.set(N(ad), context.register(kopya));
    degistir(akis, bas, son, `/${ad} Do`);
    formDegisti = true;
  }
  return { uclar, formDegisti };
}

function bosAd(d: PDFDict, on: string) {
  let i = 1;
  while (d.has(N(`${on}${i}`))) i++;
  return `${on}${i}`;
}

/** Yedek yazı tipinin, işlecin kaynaklarındaki adı; yoksa eklenir. */
function yedekAdi(g: Gosterim, font: PDFFont) {
  const d = g.akis.kaynak!.lookup(N('Font'), PDFDict);
  const var_ = d.entries().find(([, v]) => v === font.ref);
  if (var_) return var_[0].toString();
  const ad = bosAd(d, 'PaftaF');
  d.set(N(ad), font.ref);
  return `/${ad}`;
}
