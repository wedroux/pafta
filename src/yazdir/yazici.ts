// Windows yazıcılarına köprü (src-tauri/src/yazici.rs). Tarayıcı testinde iki sahte yazıcı vardır, basılan iş `globalThis.__baski` olur.
import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { uyanKagit, type Kagit, type Yuz } from './yerlesim';

export type YaziciAdi = { ad: string; varsayilan: boolean };
export type Secili = { kagit: number; yatay: boolean; kopya: number; cift: number; renkli: boolean };
export type Bilgi = { kagitlar: { id: number; ad: string; w: number; h: number }[]; ciftYuz: boolean; renkli: boolean; enCokKopya: number; dosyaya: string | null; secili: Secili };
export type Is = { yazici: string; ad: string; kopya: number; harmanla: boolean; gri: boolean; toner: boolean; resim: boolean; cift: number; cikti: string | null; yuzler: Pick<Yuz, 'kagit' | 'yatay' | 'yerler' | 'cizgi' | 'etiket'>[] };

const TAKLIT_KAGIT = [{ id: 1, ad: 'Letter', w: 612, h: 792 }, { id: 9, ad: 'A4', w: 595.28, h: 841.89 }, { id: 11, ad: 'A5', w: 419.53, h: 595.28 }];
const taklit = {
  yazicilar: () => [{ ad: 'Deneme Lazer', varsayilan: true }, { ad: 'Deneme PDF', varsayilan: false }],
  yazici_bilgi: ({ ad }: { ad: string }) => {
    const lazer = ad === 'Deneme Lazer';
    return { kagitlar: TAKLIT_KAGIT, ciftYuz: lazer, renkli: !lazer, enCokKopya: 99, dosyaya: lazer ? null : 'pdf', secili: { kagit: 9, yatay: false, kopya: 1, cift: 1, renkli: !lazer } };
  },
  yazici_paylar: ({ ad, kagitlar }: { ad: string; kagitlar: number[] }) =>
    kagitlar.map((id) => {
      const p = ad === 'Deneme Lazer' ? 12 : 0;
      const { w, h } = TAKLIT_KAGIT.find((k) => k.id === id)!;
      return { id, w, h, dikey: [p, p, p, p], yatay: [p, p, p, p] };
    }),
  yazici_ozellik: () => ({ kagit: 11, yatay: false, kopya: 2, cift: 2, renkli: false }),
};
const cagir = <T,>(ad: keyof typeof taklit, veri: object = {}): Promise<T> =>
  isTauri() ? invoke<T>(ad, veri as Record<string, unknown>) : Promise.resolve((import.meta.env.DEV ? taklit[ad](veri as never) : []) as T);

export const yazicilar = () => cagir<YaziciAdi[]>('yazicilar');
export const yaziciBilgi = (ad: string) => cagir<Bilgi>('yazici_bilgi', { ad });
export const yaziciPaylar = (ad: string, kagitlar: number[]) => cagir<Kagit[]>('yazici_paylar', { ad, kagitlar });
/** Yazıcının kendi ayar penceresi; vazgeçilirse null. */
export const yaziciOzellik = (ad: string, o: { kagit: number; yatay: boolean; cift: number }) => cagir<Secili | null>('yazici_ozellik', { ad, ...o });
export const kagitBul = (b: Bilgi, s: { w: number; h: number }) => uyanKagit(s, b.kagitlar)?.id;

/** PDF'e basan yazıcıda dosyanın yeri; vazgeçilirse null. */
export const ciktiYeri = (ad: string, uzanti: string) =>
  isTauri() ? invoke<string | null>('plugin:dialog|save', { options: { defaultPath: `${ad}.${uzanti}`, filters: [{ name: uzanti.toUpperCase(), extensions: [uzanti] }] } }) : Promise.resolve(`C:\\deneme.${uzanti}`);

export async function yazdir(is: Is, pdf: Uint8Array, basilan: (n: number) => void) {
  if (!isTauri()) return void ((globalThis as { __baski?: unknown }).__baski = { is, pdf });
  const j = new TextEncoder().encode(JSON.stringify(is));
  const govde = new Uint8Array(4 + j.length + pdf.length);
  new DataView(govde.buffer).setUint32(0, j.length, true);
  govde.set(j, 4);
  govde.set(pdf, 4 + j.length);
  const birak = await listen<number>('yazdirma', (e) => basilan(e.payload));
  try {
    await invoke('yazdir', govde);
  } finally {
    birak();
  }
}
export const yazdirDur = () => void (isTauri() && invoke('yazdir_dur'));
