// Satır bulma sayfa başına 100-200 ms sürer; arayüz takılmasın diye ayrı iş parçacığında yapılır.
import { satirBul, type Duzen } from './satirlar';

export type Istek = { no: number; resim: Blob };
export type Yanit = { no: number; duzen?: Duzen; hata?: string };

addEventListener('message', async ({ data: { no, resim } }: MessageEvent<Istek>) => {
  try {
    const bit = await createImageBitmap(resim);
    const c = new OffscreenCanvas(bit.width, bit.height).getContext('2d', { willReadFrequently: true })!;
    c.drawImage(bit, 0, 0);
    bit.close();
    postMessage({ no, duzen: satirBul(c.getImageData(0, 0, c.canvas.width, c.canvas.height)) } satisfies Yanit);
  } catch (h) {
    postMessage({ no, hata: String(h) } satisfies Yanit);
  }
});
