// Türkiye'deki kişisel bilgi biçimleri. Sağlaması olanlar sağlamayla elenir.
const rakam = (s: string) => s.replace(/\D/g, '');

export function tcGecerli(s: string) {
  const d = [...rakam(s)].map(Number);
  if (d.length !== 11 || d[0] === 0) return false;
  const tek = d[0] + d[2] + d[4] + d[6] + d[8];
  const cift = d[1] + d[3] + d[5] + d[7];
  return (((tek * 7 - cift) % 10) + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b) % 10 === d[10];
}

export function ibanGecerli(s: string) {
  const t = s.replace(/[\s-]/g, '').toUpperCase();
  if (!/^TR\d{24}$/.test(t)) return false;
  let kalan = 0;
  // T=29, R=27
  for (const c of t.slice(4) + '2927' + t.slice(2, 4)) kalan = (kalan * 10 + +c) % 97;
  return kalan === 1;
}

export function kartGecerli(s: string) {
  const d = rakam(s);
  if (d.length < 13 || d.length > 19 || /^0+$/.test(d)) return false;
  let t = 0;
  for (let i = 0; i < d.length; i++) {
    let n = +d[d.length - 1 - i];
    if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
    t += n;
  }
  return t % 10 === 0;
}

export type Tur = 'tc' | 'telefon' | 'eposta' | 'iban' | 'kart';

export const TURLER: Record<Tur, { ad: string; desen: RegExp; gecerli?: (s: string) => boolean }> = {
  tc: { ad: 'T.C. kimlik no', desen: /(?<![\d])[1-9]\d{10}(?!\d)/g, gecerli: tcGecerli },
  telefon: {
    ad: 'Telefon',
    desen: /(?<![\w+])(?:(?:\+|00)90[\s.-]{0,2}|0[\s.-]?)?(?:\([2-5]\d{2}\)|[2-5]\d{2})[\s.-]{0,2}\d{3}[\s.-]?\d{2}[\s.-]?\d{2}(?!\d)|\+(?!90)\d{1,3}(?:[\s.()-]{0,2}\d){7,12}(?!\d)/g,
  },
  eposta: { ad: 'E-posta', desen: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu },
  iban: { ad: 'IBAN', desen: /(?<![A-Za-z])TR(?:[\s-]?\d){24}(?!\d)/gi, gecerli: ibanGecerli },
  kart: { ad: 'Kart numarası', desen: /(?<!\d)\d(?:[ \u00a0-]?\d){12,18}(?!\d)/g, gecerli: kartGecerli },
};

export type Eslesme = { bas: number; son: number; tur: string; metin: string };

/** Metindeki eşleşmeler; aynı yere iki tür uyarsa ilki (daha belirli olan) kalır. */
export function bul(metin: string, turler: Tur[], sozcuk: string): Eslesme[] {
  const l: Eslesme[] = [];
  const ekle = (bas: number, parca: string, tur: string) => {
    const son = bas + parca.length;
    if (!l.some((x) => bas < x.son && son > x.bas)) l.push({ bas, son, tur, metin: parca });
  };
  for (const t of ['iban', 'eposta', 'tc', 'kart', 'telefon'] as Tur[]) {
    if (!turler.includes(t)) continue;
    const { desen, gecerli, ad } = TURLER[t];
    for (const m of metin.matchAll(desen)) if (!gecerli || gecerli(m[0])) ekle(m.index, m[0], ad);
  }
  // Harf harf küçültme uzunluğu korur, böylece sıra numaraları özgün metinle aynı kalır.
  const kucult = (s: string) => Array.from(s, (c) => c.toLocaleLowerCase('tr')[0]).join('');
  const s = kucult(sozcuk.trim()).split(/\s+/).filter(Boolean);
  if (s.length) {
    const desen = new RegExp(s.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'g');
    for (const m of kucult(metin).matchAll(desen)) ekle(m.index, metin.slice(m.index, m.index + m[0].length), 'Sözcük');
  }
  return l.sort((a, b) => a.bas - b.bas);
}
