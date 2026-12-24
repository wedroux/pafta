// İmza ve resim için tuval işleri: kırpma, mürekkep rengi, fotoğraftan zemin ayıklama.

export const MUREKKEP = { siyah: '#16191d', mavi: '#1f3f99' } as const;
export type Murekkep = keyof typeof MUREKKEP;

export function tuval(en: number, boy: number) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(en));
  c.height = Math.max(1, Math.round(boy));
  return c;
}

export const sigdir = (en: number, boy: number, enCok: number, boyCok: number) => {
  const o = Math.min(1, enCok / en, boyCok / boy);
  return { width: en * o, height: boy * o };
};

export async function resimAc(veri: Blob, enCok: number) {
  const bmp = await createImageBitmap(veri).catch(() => {
    throw 'Bu dosya okunabilir bir resim değil.';
  });
  const { width, height } = sigdir(bmp.width, bmp.height, enCok, enCok);
  const c = tuval(width, height);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return c;
}

export const baytlar = (url: string) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (h) => h.charCodeAt(0));

/** Mürekkebin çevresindeki boşluğu atar ve küçültür; hiç mürekkep yoksa null. */
export function imzaPng(c: HTMLCanvasElement): string | null {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height);
  const satir = new Uint32Array(c.height);
  const sutun = new Uint32Array(c.width);
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (data[(y * c.width + x) * 4 + 3] > 40) {
        satir[y]++;
        sutun[x]++;
      }
  // Tek tük lekeler kırpmayı genişletmesin.
  const dolu = (n: number) => n > 1;
  const x0 = sutun.findIndex(dolu);
  const y0 = satir.findIndex(dolu);
  if (x0 < 0 || y0 < 0) return null;
  let x1 = sutun.length - 1;
  let y1 = satir.length - 1;
  while (!dolu(sutun[x1])) x1--;
  while (!dolu(satir[y1])) y1--;
  const pay = 4;
  const en = x1 - x0 + 1 + 2 * pay;
  const boy = y1 - y0 + 1 + 2 * pay;
  const s = sigdir(en, boy, 600, 300);
  const k = tuval(s.width, s.height);
  k.getContext('2d')!.drawImage(c, x0 - pay, y0 - pay, en, boy, 0, 0, k.width, k.height);
  return k.toDataURL('image/png');
}

/**
 * Kâğıttaki imzayı ayırır: her noktanın parlaklığı çevresindeki kâğıda oranlanır,
 * böylece gölgeli fotoğrafta da zemin saydam kalır. `esik` büyüdükçe soluk çizgiler de alınır.
 */
export function zeminsiz(foto: HTMLCanvasElement, esik: number, renk: string) {
  const { width, height } = foto;
  const kucuk = tuval(width / 24, height / 24);
  kucuk.getContext('2d')!.drawImage(foto, 0, 0, kucuk.width, kucuk.height);
  const zemin = tuval(width, height);
  const z = zemin.getContext('2d')!;
  z.drawImage(kucuk, 0, 0, width, height);
  const arka = z.getImageData(0, 0, width, height).data;
  const c = tuval(width, height);
  const x = c.getContext('2d')!;
  x.drawImage(foto, 0, 0);
  const res = x.getImageData(0, 0, width, height);
  const d = res.data;
  const parlak = (a: Uint8ClampedArray, i: number) => 0.299 * a[i] + 0.587 * a[i + 1] + 0.114 * a[i + 2];
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(renk.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    const oran = parlak(d, i) / Math.max(1, parlak(arka, i));
    const a = Math.min(1, Math.max(0, (esik - oran) / 0.12)) * d[i + 3];
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
  }
  x.putImageData(res, 0, 0);
  return c;
}

/** Kurulu el yazısı fontu; yoksa null (eğik yedek kullanılır). Ölçü, yedek fonttan farklıysa font vardır. */
function elYazisiFontu() {
  const x = tuval(1, 1).getContext('2d')!;
  const olc = (f: string) => ((x.font = `40px ${f}`), x.measureText('Örnek Şığ mwli').width);
  return ['Segoe Script', 'Ink Free'].find((f) => olc(`"${f}", monospace`) !== olc('monospace')) ?? null;
}

export function yazili(metin: string, renk: string) {
  const f = elYazisiFontu();
  const font = f ? `96px "${f}"` : 'italic 96px "Segoe UI", sans-serif';
  const olcu = tuval(1, 1).getContext('2d')!;
  olcu.font = font;
  const c = tuval(olcu.measureText(metin).width + 200, 260);
  const x = c.getContext('2d')!;
  x.font = font;
  x.fillStyle = renk;
  x.textBaseline = 'alphabetic';
  x.fillText(metin, 100, 170);
  return c;
}
