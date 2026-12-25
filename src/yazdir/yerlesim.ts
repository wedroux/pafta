// Hangi sayfa kâğıdın neresine basılır. Önizleme de yazıcı da bu listeyi çizer; ikisi ayrı hesap yapmaz.
// Ölçüler nokta (1/72 inç), başlangıç kâğıdın sol üst köşesi.

type Dortlu = [number, number, number, number];
/** `dikey`, `yatay`: yazıcının basamadığı kenarlar (sol, üst, sağ, alt). */
export type Kagit = { id: number; w: number; h: number; dikey: Dortlu; yatay: Dortlu };
/** `sira`: hazırlanan PDF'teki yeri, `no`: belgedeki numarası. `kesit`: yalnız bir parçası basılacaksa oranla (x, y, en, boy). */
export type Sayfa = { sira: number; no: number; w: number; h: number; kesit?: Dortlu };
export type Yer = { sayfa: number; kesit?: Dortlu; yer: Dortlu; don: 0 | 1 | 3 };
/** Kâğıdın bir yüzü. */
export type Yuz = { kagit: number; yatay: boolean; w: number; h: number; pay: Dortlu; yerler: Yer[]; cizgi: Dortlu[]; etiket?: [number, number, string]; olcek: number; kesildi?: boolean };

export type Boyutlama = 'sigdir' | 'gercek' | 'daralt' | 'ozel';
export type Sira = 'yatay' | 'yatay-ters' | 'dikey' | 'dikey-ters';
export type Secim = {
  duzen: 'boyut' | 'poster' | 'coklu' | 'kitapcik';
  yon: 'oto' | 'dikey' | 'yatay';
  boyut: Boyutlama;
  /** Yüzde. */
  olcek: number;
  posterOlcek: number;
  /** mm */
  ortusme: number;
  kesimIzi: boolean;
  etiket: boolean;
  /** Bir yüze kaç sayfa. */
  coklu: number;
  sira: Sira;
  cerceve: boolean;
  cilt: 'sol' | 'sag';
  yuzler: 'iki' | 'on' | 'arka';
  ters: boolean;
  ciftYuz: boolean;
};

const MM = 72 / 25.4;
const IZGARA: Record<number, [number, number]> = { 2: [1, 2], 4: [2, 2], 6: [2, 3], 9: [3, 3], 16: [4, 4] };
export const COKLU = Object.keys(IZGARA).map(Number);

const yuzAc = (k: Kagit, yatay: boolean): Yuz => ({ kagit: k.id, yatay, w: yatay ? k.h : k.w, h: yatay ? k.w : k.h, pay: yatay ? k.yatay : k.dikey, yerler: [], cizgi: [], olcek: 1 });
const alan = (y: Yuz): Dortlu => [y.pay[0], y.pay[1], y.w - y.pay[0] - y.pay[2], y.h - y.pay[1] - y.pay[3]];

/** Sayfayı kutuya sığdırıp ortalar; `cevir` ise daha büyük basılacaksa çeyrek döner. */
function oturt(s: Sayfa, [x, y, w, h]: Dortlu, cevir: boolean, enCok = Infinity): Yer & { olcek: number } {
  const duz = Math.min(w / s.w, h / s.h, enCok);
  const yan = Math.min(w / s.h, h / s.w, enCok);
  const don = cevir && yan > duz * 1.001;
  const o = don ? yan : duz;
  const [en, boy] = don ? [s.h * o, s.w * o] : [s.w * o, s.h * o];
  return { sayfa: s.sira, kesit: s.kesit, yer: [x + (w - en) / 2, y + (h - boy) / 2, en, boy], don: don ? 1 : 0, olcek: o };
}

/** Kâğıdın ortasına, kenar payına bakmadan. */
const ortala = (s: Sayfa, y: Yuz, o: number): Yer => ({ sayfa: s.sira, kesit: s.kesit, yer: [(y.w - s.w * o) / 2, (y.h - s.h * o) / 2, s.w * o, s.h * o], don: 0 });

/** Sayfanın boyuna uyan kâğıt (2 mm payla, yan da olabilir). */
export const uyanKagit = <K extends { w: number; h: number }>(s: { w: number; h: number }, l: K[]) =>
  l.find((k) => Math.abs(Math.min(s.w, s.h) - Math.min(k.w, k.h)) < 2 * MM && Math.abs(Math.max(s.w, s.h) - Math.max(k.w, k.h)) < 2 * MM);

export function yerlestir(sayfalar: Sayfa[], kagitSec: (s: Sayfa) => Kagit, o: Secim): Yuz[] {
  const kagit = sayfalar.length ? kagitSec(sayfalar[0]) : null;
  if (!kagit) return [];
  const yatayMi = (oto: boolean) => (o.yon === 'oto' ? oto : o.yon === 'yatay');
  let yuzler: Yuz[] = [];

  if (o.duzen === 'boyut') {
    for (const s of sayfalar) {
      const y = yuzAc(kagitSec(s), yatayMi(s.w > s.h));
      const a = alan(y);
      const sigan = Math.min(a[2] / s.w, a[3] / s.h);
      const tasar = sigan < 0.9999;
      y.olcek = o.boyut === 'sigdir' ? sigan : o.boyut === 'daralt' ? Math.min(1, sigan) : o.boyut === 'ozel' ? o.olcek / 100 : 1;
      y.yerler = [o.boyut === 'sigdir' || (o.boyut === 'daralt' && tasar) ? oturt(s, a, false) : ortala(s, y, y.olcek)];
      // Kâğıtla aynı boydaki sayfanın boş kenarı paya girer; uyarı yalnız kâğıttan taşan için.
      y.kesildi = s.w * y.olcek > y.w + 1 || s.h * y.olcek > y.h + 1;
      yuzler.push(y);
    }
  }

  if (o.duzen === 'poster') {
    for (const s of sayfalar) {
      const [W, H] = [(s.w * o.posterOlcek) / 100, (s.h * o.posterOlcek) / 100];
      const bol = (yatay: boolean) => {
        const y = yuzAc(kagit, yatay);
        // Kesim izi ve etiket için kenarda yer kalır.
        const ek = o.kesimIzi || o.etiket ? 14 : 0;
        const [x, ust, w, h] = alan(y);
        const a: Dortlu = [x + ek, ust + ek, w - 2 * ek, h - 2 * ek];
        const or = Math.min(o.ortusme * MM, a[2] / 2, a[3] / 2);
        const say = (t: number, b: number) => (t <= b + 0.5 ? 1 : Math.ceil((t - or - 0.5) / (b - or)));
        return { a, or, n: say(W, a[2]), m: say(H, a[3]), yatay };
      };
      const [d, t] = [bol(false), bol(true)];
      // Otomatik yönde daha az kâğıt isteyen; eşitse sayfanın yönü.
      const oto = t.n * t.m !== d.n * d.m ? t.n * t.m < d.n * d.m : s.w > s.h;
      const { a, or, n, m, yatay } = yatayMi(oto) ? t : d;
      const [gx, gy] = [n * (a[2] - or) + or, m * (a[3] - or) + or];
      // Resim bütün kâğıtların ortasında durur.
      const [sx, sy] = [(gx - W) / 2, (gy - H) / 2];
      const k0 = s.kesit ?? [0, 0, 1, 1];
      for (let j = 0; j < m; j++)
        for (let i = 0; i < n; i++) {
          const y = yuzAc(kagit, yatay);
          y.olcek = o.posterOlcek / 100;
          const [px, py] = [i * (a[2] - or) - sx, j * (a[3] - or) - sy];
          const [x1, y1, x2, y2] = [Math.max(0, px), Math.max(0, py), Math.min(W, px + a[2]), Math.min(H, py + a[3])];
          if (x2 > x1 && y2 > y1)
            y.yerler = [{ sayfa: s.sira, don: 0, kesit: [k0[0] + (x1 / W) * k0[2], k0[1] + (y1 / H) * k0[3], ((x2 - x1) / W) * k0[2], ((y2 - y1) / H) * k0[3]], yer: [a[0] + x1 - px, a[1] + y1 - py, x2 - x1, y2 - y1] }];
          if (o.kesimIzi)
            for (const [cx, yx] of [[a[0], -1], [a[0] + a[2], 1]] as const)
              for (const [cy, yy] of [[a[1], -1], [a[1] + a[3], 1]] as const) y.cizgi.push([cx + yx * 3, cy, cx + yx * 12, cy], [cx, cy + yy * 3, cx, cy + yy * 12]);
          if (o.etiket) y.etiket = [a[0] + 20, y.pay[1] + 1, `Sayfa ${s.no} · satır ${j + 1}, sütun ${i + 1}`];
          yuzler.push(y);
        }
    }
  }

  if (o.duzen === 'coklu') {
    const [az, cok] = IZGARA[o.coklu] ?? IZGARA[2];
    // İki ve altıda ızgara kare değildir: sayfalar dikse kâğıt yan yatar.
    const dik = sayfalar.filter((s) => s.h >= s.w).length * 2 >= sayfalar.length;
    const yatay = yatayMi(az === cok ? !dik : dik);
    const [sutun, satir] = yatay ? [cok, az] : [az, cok];
    for (let i = 0; i < sayfalar.length; i += o.coklu) {
      const y = yuzAc(kagit, yatay);
      const [ax, ay, aw, ah] = alan(y);
      const bosluk = 6;
      const [hw, hh] = [(aw - bosluk * (sutun - 1)) / sutun, (ah - bosluk * (satir - 1)) / satir];
      sayfalar.slice(i, i + o.coklu).forEach((s, n) => {
        const dikeyDizi = o.sira.startsWith('dikey');
        let [st, sr] = dikeyDizi ? [Math.floor(n / satir), n % satir] : [n % sutun, Math.floor(n / sutun)];
        if (o.sira.endsWith('ters')) st = sutun - 1 - st;
        const yer = oturt(s, [ax + st * (hw + bosluk), ay + sr * (hh + bosluk), hw, hh], true);
        if (!n) y.olcek = yer.olcek;
        y.yerler.push({ sayfa: yer.sayfa, kesit: yer.kesit, yer: yer.yer, don: yer.don });
        if (o.cerceve) y.cizgi.push(...cerceve(yer.yer));
      });
      yuzler.push(y);
    }
  }

  if (o.duzen === 'kitapcik') {
    const n = Math.ceil(sayfalar.length / 4) * 4;
    for (let i = 0; i < n / 2; i++) {
      const on = i % 2 === 0;
      if ((o.yuzler === 'on' && !on) || (o.yuzler === 'arka' && on)) continue;
      const y = yuzAc(kagit, true);
      const [ax, ay, , ah] = alan(y);
      const orta = y.w / 2;
      // Katlanınca sıralı olsun: ön yüzde son ve ilk, arkada ikinci ve sondan bir önceki.
      const cift: [number, number] = on ? [n - 1 - i, i] : [i, n - 1 - i];
      if (o.cilt === 'sag') cift.reverse();
      const yari = orta - Math.max(ax, y.pay[2]);
      cift.forEach((no, taraf) => {
        const s = sayfalar[no];
        if (!s) return;
        const yer = oturt(s, [taraf ? orta : orta - yari, ay, yari, ah], true);
        // Sırt payı kalmasın: sayfa katlama yerine yaslanır.
        yer.yer[0] = taraf ? orta : orta - yer.yer[2];
        y.olcek = yer.olcek;
        y.yerler.push({ sayfa: yer.sayfa, kesit: yer.kesit, yer: yer.yer, don: yer.don });
      });
      yuzler.push(y);
    }
  }

  if (o.ters) {
    // İki yüze basarken yaprak yaprak ters çevrilir, yoksa ön ile arka yer değiştirir.
    const boy = o.ciftYuz ? 2 : 1;
    const yaprak: Yuz[][] = [];
    for (let i = 0; i < yuzler.length; i += boy) yaprak.push(yuzler.slice(i, i + boy));
    const son = yaprak.at(-1);
    if (son && son.length < boy) son.push({ ...yuzAc(kagit, son[0].yatay), kagit: son[0].kagit });
    yuzler = yaprak.reverse().flat();
  }
  return yuzler;
}

const cerceve = ([x, y, w, h]: Dortlu): Dortlu[] => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];
