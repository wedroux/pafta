import type { Istek, Yanit } from './isci';
import type { Duzen } from './satirlar';

let isci: Worker | null = null;
let sira = 0;
const bekleyen = new Map<number, { coz: (d: Duzen) => void; at: (h: unknown) => void }>();

function baslat() {
  const w = new Worker(new URL('./isci.ts', import.meta.url), { type: 'module' });
  w.onmessage = ({ data: { no, duzen, hata } }: MessageEvent<Yanit>) => {
    const b = bekleyen.get(no);
    bekleyen.delete(no);
    if (duzen) b?.coz(duzen);
    else b?.at(hata);
  };
  // İşçi yüklenemez ya da çökerse bekleyen sayfalar tek parça sayılır; sonraki istek yenisini başlatır.
  w.onerror = (e) => {
    w.terminate();
    isci = null;
    bekleyen.forEach((b) => b.at(e.message));
    bekleyen.clear();
  };
  return w;
}

/** Sayfa resmindeki satırlar; ilk kullanımda başlayan işçide bulunur. */
export const satirlariBul = (resim: Blob) =>
  new Promise<Duzen>((coz, at) => {
    bekleyen.set(++sira, { coz, at });
    (isci ??= baslat()).postMessage({ no: sira, resim } satisfies Istek);
  });
