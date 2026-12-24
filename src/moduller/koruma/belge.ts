import type { DocumentHandle, PageHandle } from '@embedpdf/engine-core/runtime';
import type { Rect } from '@embedpdf/core-geometry';
import type { Baglam } from '../../modul';

export const nefes = () => new Promise<void>((r) => setTimeout(r));

/** Belgenin ayrı bir kopyasını motorda açar; açık belgeye dokunmadan okumak ve değiştirmek için. */
export async function motorda<T>(veri: Uint8Array, sifre: string | undefined, is: (d: DocumentHandle) => Promise<T>): Promise<T> {
  // motor.ts modülleri içe aktardığından durağan import döngü kurardı.
  const { motor } = await import('../../motor');
  const d = await motor.open({ kind: 'bytes', bytes: veri.slice() }, sifre ? { password: sifre } : undefined);
  try {
    return await is(d);
  } finally {
    await d.close();
  }
}

export const sayfaListesi = async (d: DocumentHandle) => (await d.pages.list()).pages;

export const KISITLI = 'Bu belge sahibinin parolasıyla kısıtlanmış, bu işlem yapılamaz.';

/** pdf-lib dosyayı baştan yazınca sahibin kısıtları düşer; kısıtlı belgede hiç yazmayız. */
export async function kisitDenetle(b: Pick<Baglam, 'veri' | 'dosya'>) {
  const veri = await b.veri();
  const serbest = await motorda(veri, b.dosya.sifre, async (d) => {
    const s = d.security.state;
    return s.encryption.state !== 'encrypted' || (s.permissions.known && s.permissions.allAllowed);
  });
  if (!serbest) throw KISITLI;
  return veri;
}

export type Karakter = { i: number; kutu: Rect };

const kutula = (n: { x: number; y: number }[]): Rect => {
  const x = Math.min(...n.map((p) => p.x));
  const y = Math.min(...n.map((p) => p.y));
  return { x, y, width: Math.max(...n.map((p) => p.x)) - x, height: Math.max(...n.map((p) => p.y)) - y };
};
export const dortgenKutusu = (q: object) => kutula(Object.values(q));

/** Sayfadaki her görünür karakterin sırası ve sayfa uzayındaki kutusu (sol üstten, y aşağı). */
export async function karakterler(sayfa: PageHandle): Promise<Karakter[]> {
  const { runs } = await sayfa.text.layout();
  const l: Karakter[] = [];
  for (const run of runs)
    run.glyphs.forEach((g, j) => {
      if (g.empty || g.space) return;
      const k = g.loose as object;
      l.push({ i: run.start + j, kutu: 'width' in k ? (k as Rect) : dortgenKutusu(k) });
    });
  return l;
}

export const icinde = (k: Rect, b: Rect) => {
  const x = k.x + k.width / 2;
  const y = k.y + k.height / 2;
  return x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height;
};

export const kucult = (s: string) => s.toLocaleLowerCase('tr');
/** Karşılaştırma biçimi: küçük harf, boşluksuz. */
export const duz = (s: string) => kucult(s).replace(/\s+/g, '');
