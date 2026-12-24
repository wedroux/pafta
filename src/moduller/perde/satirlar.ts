// Sayfanın resminden satırları bulur. Metin katmanına bakmaz: taranmış ve elle yazılmış sayfada da aynı çalışır.

/** Uzunlukların birimi sayfanın görünen enidir; yakınlaştırma ve çözünürlük değişse de geçerli kalır. */
export type Sinir = { y: number; paragraf: boolean };
/** Okuma sırasındaki bir parça: bütün en ya da bir sütun. `sinirlar` satır aralarıdır, sonuncusu parçanın sonudur. */
export type Bolge = { x0: number; x1: number; y0: number; y1: number; sinirlar: Sinir[] };
/** `egim`: taramanın eğikliği (radyan). Bölgeler sayfa bu kadar düzeltilmiş gibi verilir; `cevir` gerçek yere taşır. */
export type Duzen = { boy: number; egim: number; bolgeler: Bolge[] };
export type Resim = { width: number; height: number; data: Uint8ClampedArray };
type Nokta = [x: number, y: number];

/** Eğik taramada düzeltilmiş çerçeve sayfanın dışına taşar; ilk ve son parça bu pay kadar uzatılır. */
const PAY = 0.12;
const bolge = (x0: number, x1: number, y0: number, y1: number, sinirlar: Sinir[] = [{ y: y1, paragraf: true }]): Bolge => ({ x0, x1, y0, y1, sinirlar });
export const duzSayfa = (boy: number): Duzen => ({ boy, egim: 0, bolgeler: [bolge(0, 1, 0, boy)] });

/** Düzeltilmiş çerçeveden sayfaya; `yon` -1 ise tersi. */
export function cevir({ boy, egim }: Duzen, [x, y]: Nokta, yon = 1): Nokta {
  if (!egim) return [x, y];
  const c = Math.cos(egim);
  const s = Math.sin(egim) * yon;
  return [0.5 + (x - 0.5) * c - (y - boy / 2) * s, boy / 2 + (x - 0.5) * s + (y - boy / 2) * c];
}

const orta = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0;

/** Çevresinden belirgin ayrılan noktalar. Gölgeli taramada, renkli zeminde ve koyu slaytta da yazıyı verir. */
function murekkep({ width: w, height: h, data: p }: Resim) {
  const g = new Uint8Array(w * h);
  const t = new Uint32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, s = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      s += g[y * w + x] = (p[i] * 77 + p[i + 1] * 150 + p[i + 2] * 29) >> 8;
      t[(y + 1) * (w + 1) + x + 1] = t[y * (w + 1) + x + 1] + s;
    }
  const r = Math.max(8, Math.round(w / 40));
  const fark = new Int16Array(w * h);
  let [koyu, acik] = [0, 0];
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - r) * (w + 1);
    const b = Math.min(h, y + r + 1) * (w + 1);
    const n = (b - a) / (w + 1);
    for (let x = 0; x < w; x++) {
      const c = Math.max(0, x - r);
      const d = Math.min(w, x + r + 1);
      const top = t[b + d] - t[a + d] - t[b + c] + t[a + c];
      const f = (fark[y * w + x] = top / (n * (d - c)) - g[y * w + x]);
      if (f > 0) koyu += f * f;
      else acik += f * f;
    }
  }
  // Yazı zemininden çok ayrılır, yanındaki boşluk az: hangi yön ağır basıyorsa mürekkep odur (koyu slaytta açık renk).
  const yon = koyu >= acik ? 1 : -1;
  const m = Uint8Array.from(fark, (f) => (f * yon > 30 ? 1 : 0));
  // Toz: harften küçük, tek başına duran lekeler atılır (i noktasının gitmesi satırı değiştirmez).
  const x: number[] = [];
  const y: number[] = [];
  const leke: number[] = [];
  for (let k = 0; k < m.length; k++) {
    if (m[k] !== 1) continue;
    leke.length = 0;
    leke.push(k);
    m[k] = 2;
    for (let i = 0; i < leke.length; i++)
      for (const dy of [-w, 0, w])
        for (let dx = -1; dx <= 1; dx++) {
          const q = leke[i] + dy + dx;
          if (m[q] === 1) (m[q] = 2), leke.push(q);
        }
    if (leke.length > 9) for (const q of leke) x.push(q % w), y.push((q / w) | 0);
  }
  return { x, y };
}

/** Satırlar en keskin hangi açıda ayrılıyorsa sayfa o kadar eğiktir. Belirgin bir kazanç yoksa düz sayılır. */
function egimBul(n: { x: number[]; y: number[] }, w: number, h: number) {
  const adim = Math.max(1, Math.floor(n.x.length / 40_000));
  const puan = (derece: number) => {
    const m = Math.tan((derece * Math.PI) / 180);
    const kova = new Float64Array(h + w);
    for (let i = 0; i < n.x.length; i += adim) kova[Math.round(n.y[i] - m * (n.x[i] - w / 2) + w / 2)]++;
    // Satırla boşluk arasındaki geçiş ne kadar keskinse puan o kadar yüksek.
    let t = 0;
    for (let i = 2; i < kova.length; i++) t += (kova[i] - kova[i - 2]) ** 2;
    return t;
  };
  let en = 0;
  let p = puan(0) * 1.2;
  for (let d = -4; d <= 4; d += 0.25) {
    const q = d && puan(d);
    if (q > p) (p = q), (en = d);
  }
  return Math.abs(en) === 4 ? 0 : (en * Math.PI) / 180;
}

type Bant = { a: number; b: number; x0: number; x1: number };

/** Dikdörtgenin içindeki mürekkepli satır bantları. */
function bantlar(m: Uint8Array, w: number, x0: number, x1: number, y0: number, y1: number): Bant[] {
  const say = Array.from({ length: y1 - y0 }, (_, i) => {
    let n = 0;
    for (let x = x0, k = (y0 + i) * w; x < x1; x++) n += m[k + x];
    return n;
  });
  const kosular = (a: number, b: number, esik: number) => {
    const l: Nokta[] = [];
    for (let y = a, bas = -1; y <= b; y++) {
      const var_ = y < b && say[y] > esik;
      if (var_ && bas < 0) bas = y;
      if (var_ || bas < 0) continue;
      l.push([bas, y]);
      bas = -1;
    }
    return l;
  };
  // Harf gövdelerinin (kuyruksuz) boyundan satır boyu: gövde yaklaşık yarısıdır.
  const dolu = say.filter(Boolean).sort((a, b) => a - b);
  if (!dolu.length) return [];
  const govde = orta(kosular(0, say.length, dolu[Math.floor(dolu.length * 0.6)] * 0.5).map(([a, b]) => b - a).filter((k) => k > 3)) || 8;
  const satir = Math.min(govde * 2, w * 0.05);

  let l = kosular(0, say.length, 0).flatMap(([a, b]): Nokta[] => {
    if (b - a < satir * 1.6) return [[a, b]];
    // Kuyruklu harfler alttaki satıra değiyor: aradaki en seyrek yerden bölünür.
    const cekirdek = kosular(a, b, orta(say.slice(a, b)) * 0.45).filter(([p, q]) => q - p >= govde * 0.4);
    const kes = [a];
    for (let i = 1; i < cekirdek.length; i++) {
      const [p, q] = [cekirdek[i - 1][1], cekirdek[i][0]];
      const az = Math.min(...say.slice(p, q));
      const komsu = Math.min(orta(say.slice(...cekirdek[i - 1])), orta(say.slice(...cekirdek[i])));
      const yerler = Array.from({ length: q - p }, (_, j) => p + j).filter((y) => say[y] === az);
      const y = yerler[yerler.length >> 1];
      if (az <= komsu * 0.3 && y - kes.at(-1)! > satir * 0.6 && b - y > satir * 0.6) kes.push(y);
    }
    return kes.map((y, i) => [y, kes[i + 1] ?? b]);
  });
  const birles = (i: number) => l.splice(i, 2, [l[i][0], l[i + 1][1]]);
  // Kesir çizgisi, üs, vurgu işareti: satır olamayacak kadar kısa parça en yakınına katılır, iki yanına da yakınsa ikisini bağlar.
  for (let i = 0; i < l.length; i++) {
    if (l[i][1] - l[i][0] >= satir * 0.4) continue;
    const ust = i ? l[i][0] - l[i - 1][1] : Infinity;
    const alt = i < l.length - 1 ? l[i + 1][0] - l[i][1] : Infinity;
    const en = Math.min(ust, alt);
    if (en > satir * 0.6) continue;
    const pay = en + satir * 0.2;
    if (alt <= pay) birles(i);
    if (ust <= pay) birles(--i);
  }
  // Tek başına ince bir çizgi (tablo, dipnot) kendi başına basış istemez; altındakiyle açılır.
  for (let i = 0; i < l.length - 1; ) l[i][1] - l[i][0] < satir * 0.25 ? birles(i) : i++;
  return l.map(([a, b]) => {
    let [s, e] = [x1, x0];
    for (let y = a + y0; y < b + y0; y++)
      for (let x = x0; x < x1; x++) if (m[y * w + x]) (s = Math.min(s, x)), (e = Math.max(e, x));
    return { a: a + y0, b: b + y0, x0: s, x1: e };
  });
}

/** Ortadaki boş şerit: iki yanı da dolu satırlarla kaplıysa sayfa iki sütunludur. */
function olukBul(m: Uint8Array, w: number, h: number) {
  const kosu = (x: number) => {
    let en: Nokta = [0, 0];
    for (let y = 0, a = 0; y <= h; y++)
      if (y === h || m[y * w + x]) {
        if (y - a > en[1] - en[0]) en = [a, y];
        a = y + 1;
      }
    return en;
  };
  let secilen: { x0: number; x1: number; a: number; b: number } | null = null;
  const l = Array.from({ length: w }, (_, x) => (x > w * 0.3 && x < w * 0.7 ? kosu(x) : ([0, 0] as Nokta)));
  for (let x = 0; x < w; x++) {
    let [a, b] = l[x];
    if (b - a < h * 0.35) continue;
    let s = x;
    const en = b - a;
    while (s + 1 < w && Math.min(b, l[s + 1][1]) - Math.max(a, l[s + 1][0]) > en * 0.94) s++, (a = Math.max(a, l[s][0])), (b = Math.min(b, l[s][1]));
    if (!secilen || s - x > secilen.x1 - secilen.x0) secilen = { x0: x, x1: s, a, b };
    x = s;
  }
  if (!secilen || secilen.x1 - secilen.x0 < w * 0.012) return null;
  const { x0, x1 } = secilen;
  // Oluğun ucu başlık satırının ortasına denk gelebilir; bütün en boyunca boş olan ilk aralığın ortasına alınır.
  const bosMu = (y: number) => !m.subarray(y * w, (y + 1) * w).includes(1);
  const aralik = (y: number, yon: 1 | -1) => {
    let p = y;
    while (p > 0 && p < h && Math.abs(p - y) < h * 0.04 && !bosMu(p)) p += yon;
    let q = p;
    while (q > 0 && q < h && bosMu(q)) q += yon;
    return q <= 0 ? 0 : q >= h ? h : bosMu(p) ? (p + q) >> 1 : y;
  };
  const a = aralik(secilen.a, 1);
  const b = aralik(secilen.b - 1, -1);
  if (b - a < h * 0.3) return null;
  const dolu = (l: Bant[], en: number) => l.length > 3 && orta(l.map((k) => k.x1 - k.x0)) > en * 0.6;
  const sol = bantlar(m, w, 0, x0, a, b);
  const sag = bantlar(m, w, x1, w, a, b);
  if (!sol.length || !sag.length) return null;
  const kenar = (l: Bant[]) => Math.max(...l.map((k) => k.x1)) - Math.min(...l.map((k) => k.x0));
  return dolu(sol, kenar(sol)) && dolu(sag, kenar(sag)) && kenar(sol) > w * 0.2 && kenar(sag) > w * 0.2 ? { x: (x0 + x1) >> 1, a, b } : null;
}

export function satirBul(r: Resim): Duzen {
  const { width: w, height: h } = r;
  const boy = h / w;
  const n = murekkep(r);
  const egim = egimBul(n, w, h);
  const d: Duzen = { boy, egim, bolgeler: [] };
  const m = new Uint8Array(w * h);
  for (let i = 0; i < n.x.length; i++) {
    const [x, y] = egim ? cevir(d, [n.x[i] / w, n.y[i] / w], -1).map((k) => Math.round(k * w)) : [n.x[i], n.y[i]];
    if (x >= 0 && x < w && y >= 0 && y < h) m[y * w + x] = 1;
  }
  // Çerçeve ve tablo çizgileri bütün satırları birbirine bağlar; harften uzun dikey çizgiler atılır.
  const uzun = Math.max(24, h * 0.06);
  for (let x = 0; x < w; x++)
    for (let y = 0, a = 0, bos = 0; y <= h; y++) {
      if (y < h && m[y * w + x]) bos = 0;
      else if (y === h || ++bos > 1) {
        if (y - a > uzun) for (let k = a; k < y; k++) m[k * w + x] = 0;
        a = y + 1;
        bos = 0;
      }
    }

  const cikan: Bolge[] = [];
  const pay = egim ? PAY : 0;
  const ekle = (x0: number, x1: number, y0: number, y1: number) => {
    const l = bantlar(m, w, Math.round(x0 * w), Math.round(x1 * w), y0, y1);
    if (!l.length) return false;
    const aralik = orta(l.slice(1).map((k, i) => k.a - l[i].b));
    const enCok = h * 0.12;
    const sinirlar: Sinir[] = l.flatMap((k, i) => {
      const son = i === l.length - 1;
      const bosluk = son ? Infinity : l[i + 1].a - k.b;
      // Şekil ya da ayrılamayan yazı: bir basışta sayfanın büyük kısmı açılmasın.
      const parca = k.b - k.a > h * 0.25 ? Math.ceil((k.b - k.a) / enCok) : 1;
      const ara = Array.from({ length: parca - 1 }, (_, j) => ({ y: (k.a + ((k.b - k.a) * (j + 1)) / parca) / w, paragraf: false }));
      return [...ara, { y: (son ? y1 : k.b + bosluk / 2) / w, paragraf: bosluk > aralik * 1.6 + 1 }];
    });
    cikan.push(bolge(x0, x1, y0 / w, y1 / w, sinirlar));
    return true;
  };
  const oluk = olukBul(m, w, h);
  if (oluk) {
    const bas = bantlar(m, w, 0, w, 0, oluk.a).length ? oluk.a : 0;
    const son = bantlar(m, w, 0, w, oluk.b, h).length ? oluk.b : h;
    if (bas) ekle(0, 1, 0, bas);
    ekle(0, oluk.x / w, bas, son);
    ekle(oluk.x / w, 1, bas, son);
    if (son < h) ekle(0, 1, son, h);
  } else ekle(0, 1, 0, h);
  if (!cikan.length) return duzSayfa(boy);
  for (const b of cikan) {
    if (!b.y0) b.y0 = -pay;
    if (b.y1 === boy) (b.y1 += pay), (b.sinirlar.at(-1)!.y = b.y1);
  }
  return { ...d, bolgeler: cikan };
}

/** Perdenin kenarı: `b`. bölgede `y`. Önceki bölgeler açık, sonrakiler kapalıdır; `b` bölge sayısına ulaşınca sayfa bütünüyle açıktır. */
export type Konum = { b: number; y: number };
export const KAPALI: Konum = { b: 0, y: -1 };
export const ACIK: Konum = { b: 99, y: -1 };
const AZ = 1e-4;
export const acikMi = (d: Duzen, k: Konum) => k.b >= d.bolgeler.length;
/** Kenarın gerçek yeri; kapalı sayfada bölgenin başıdır. */
export const kenarY = (d: Duzen, k: Konum) => Math.max(k.y, d.bolgeler[k.b].y0);

export function ileri(d: Duzen, k: Konum, paragraf = false): Konum {
  if (acikMi(d, k)) return k;
  const s = d.bolgeler[k.b].sinirlar.find((x) => x.y > kenarY(d, k) + AZ && (!paragraf || x.paragraf))!;
  return s && s.y < d.bolgeler[k.b].y1 - AZ ? { b: k.b, y: s.y } : { b: k.b + 1, y: -1 };
}
export function geri(d: Duzen, k: Konum): Konum {
  if (acikMi(d, k)) k = { b: d.bolgeler.length - 1, y: d.bolgeler.at(-1)!.y1 };
  const g = d.bolgeler[k.b];
  const y = kenarY(d, k);
  if (y <= g.y0 + AZ) return k.b ? geri(d, { b: k.b - 1, y: d.bolgeler[k.b - 1].y1 }) : KAPALI;
  return { b: k.b, y: g.sinirlar.findLast((x) => x.y < y - AZ)?.y ?? -1 };
}
/** Sayfadaki noktaya gelen kenar. `satir`: noktanın satırı da açılır (tıklama); yoksa tam noktada durur (sürükleme). */
export function noktada(d: Duzen, n: Nokta, satir: boolean): Konum {
  const [x, y] = cevir(d, n, -1);
  const l = d.bolgeler;
  let b = l.findIndex((g, i) => y < g.y1 && y >= (i ? g.y0 : -Infinity) && x < (g.x1 === 1 ? Infinity : g.x1));
  if (b < 0) return ACIK;
  const g = l[b];
  if (satir) return ileri(d, { b, y: y - AZ });
  return y > g.y1 - AZ ? { b: b + 1, y: -1 } : { b, y };
}

/** Örtülü kalan yerlerin köşeleri, sayfada. */
export function ortulu(d: Duzen, k: Konum): Nokta[][] {
  return d.bolgeler.flatMap((g, i) => {
    if (i < k.b) return [];
    const y = i === k.b ? kenarY(d, k) : g.y0;
    // Sayfanın kenarına dayanan parça dışarı taşar: eğik sayfanın köşesi ya da kesirli pikseldeki kenarı açıkta kalmasın.
    const x0 = g.x0 > 0 ? g.x0 : -PAY;
    const x1 = g.x1 < 1 ? g.x1 : 1 + PAY;
    const y0 = y > 0 ? y : y - PAY;
    const y1 = g.y1 < d.boy ? g.y1 : g.y1 + PAY;
    return [([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as Nokta[]).map((n) => cevir(d, n))];
  });
}
