import { invoke, isTauri } from '@tauri-apps/api/core';

/** `yol` yalnız masaüstünde vardır. `yeni`: bir aracın ürettiği, henüz diskte olmayan belge. `sifre`: açarken girilen parola. `sonra`: açılınca bir kez çalışacak araç ya da panel. */
export type Dosya = { ad: string; yol?: string; veri: () => Promise<ArrayBuffer>; yeni?: boolean; sifre?: string; sonra?: string };

const adi = (yol: string) => yol.split(/[\\/]/).pop() ?? yol;

export const yoldan = (yol: string): Dosya => ({
  ad: adi(yol),
  yol,
  veri: () => (isTauri() ? invoke<ArrayBuffer>('pdf_oku', { yol }) : fetch(yol).then((r) => r.arrayBuffer())),
});

export async function dosyaSec(): Promise<Dosya | null> {
  const test = import.meta.env.DEV && (globalThis as { __secilecek?: string[] }).__secilecek;
  if (test) return yoldan(test[0]);
  if (isTauri()) {
    const yol = await invoke<string | null>('plugin:dialog|open', {
      options: { filters: [{ name: 'PDF', extensions: ['pdf'] }] },
    });
    return yol ? yoldan(yol) : null;
  }
  return new Promise((coz) => {
    const g = Object.assign(document.createElement('input'), { type: 'file', accept: '.pdf' });
    g.onchange = () => {
      const f = g.files?.[0];
      coz(f ? { ad: f.name, veri: () => f.arrayBuffer() } : null);
    };
    g.oncancel = () => coz(null);
    g.click();
  });
}

export type Secilen = { ad: string; veri: () => Promise<ArrayBuffer> };

/**
 * PDF ya da resim seçtirir; vazgeçilirse boş liste.
 * Tarayıcı testinde pencere açılmaz: `globalThis.__secilecek` içindeki adresler (ör. `/test/pdf/form.pdf`) seçilmiş sayılır.
 */
export async function dosyalarSec(tur: 'pdf' | 'resim' | 'ikisi', cok = true): Promise<Secilen[]> {
  const uzanti = [...(tur === 'resim' ? [] : ['pdf']), ...(tur === 'pdf' ? [] : ['png', 'jpg', 'jpeg'])];
  if (isTauri()) {
    const y = await invoke<string | string[] | null>('plugin:dialog|open', {
      options: { multiple: cok, filters: [{ name: tur === 'pdf' ? 'PDF' : tur === 'resim' ? 'Resim' : 'PDF ve resim', extensions: uzanti }] },
    });
    return (y === null ? [] : [y].flat()).map((yol) => ({ ad: adi(yol), veri: () => invoke<ArrayBuffer>('kaynak_oku', { yol }) }));
  }
  const test = import.meta.env.DEV && (globalThis as { __secilecek?: string[] }).__secilecek;
  if (test) return test.map((yol) => ({ ad: adi(yol), veri: () => fetch(yol).then((r) => r.arrayBuffer()) }));
  return new Promise((coz) => {
    const g = Object.assign(document.createElement('input'), { type: 'file', multiple: cok, accept: uzanti.map((u) => `.${u}`).join() });
    g.onchange = () => coz([...(g.files ?? [])].map((f) => ({ ad: f.name, veri: () => f.arrayBuffer() })));
    g.oncancel = () => coz([]);
    g.click();
  });
}

/**
 * Bir ya da birkaç dosyayı diske verir. Tek dosyada "farklı kaydet" sorulur. Çok dosyada klasör sorulur ve içinde `klasorAdi` adlı
 * yeni bir klasör açılır; dosyalar birbirini gösteriyorsa (Markdown ve resimleri) adları değişmesin diye.
 * Yazılan yerin adını döndürür, vazgeçilirse null.
 * Tarayıcı testinde yazılmaz: `globalThis.__cikti` listesine `{ ad, veri }` olarak eklenir.
 */
export async function disari(dosyalar: { ad: string; veri: Uint8Array }[], klasorAdi = 'Pafta'): Promise<string | null> {
  if (!dosyalar.length) return null;
  if (isTauri()) {
    if (dosyalar.length === 1) {
      const [{ ad, veri }] = dosyalar;
      const uzanti = ad.split('.').pop()!;
      const yol = await invoke<string | null>('plugin:dialog|save', { options: { defaultPath: ad, filters: [{ name: uzanti.toUpperCase(), extensions: [uzanti] }] } });
      if (!yol) return null;
      await invoke('disa_yaz', veri, { headers: { yol: encodeURIComponent(yol) } });
      return adi(yol);
    }
    const ust = await invoke<string | null>('plugin:dialog|open', { options: { directory: true, title: `${dosyalar.length} dosya nereye konsun?` } });
    if (!ust) return null;
    const klasor = await invoke<string>('klasor_ac', { ust, ad: klasorAdi });
    for (const { ad, veri } of dosyalar) await invoke('disa_yaz', veri, { headers: { klasor: encodeURIComponent(klasor), ad: encodeURIComponent(ad) } });
    return adi(klasor);
  }
  if (import.meta.env.DEV) ((globalThis as { __cikti?: unknown[] }).__cikti ??= []).push(...dosyalar);
  return dosyalar[0].ad;
}

/** Yeni PDF için yer sorar; vazgeçilirse null. */
export const kayitYeri = (ad: string) =>
  invoke<string | null>('plugin:dialog|save', { options: { defaultPath: ad, filters: [{ name: 'PDF', extensions: ['pdf'] }] } });

/** Yazılan dosyayı döndürür: özgün dosya bu arada değiştiyse yanındaki yeni kopyadır. */
export async function kaydet(d: Dosya, veri: Uint8Array): Promise<Dosya> {
  if (isTauri() && d.yol) {
    const yol = await invoke<string>('pdf_kaydet', veri, { headers: { yol: encodeURIComponent(d.yol) } });
    return yol === d.yol ? d : yoldan(yol);
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([veri as BlobPart], { type: 'application/pdf' }));
  a.download = d.ad;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return d;
}

export type Son = { yol: string; ad: string; sayfa: number; toplam: number; an: number };
const ANAHTAR = 'pafta-son';

export function sonlar(): Son[] {
  try {
    const l = JSON.parse(localStorage.getItem(ANAHTAR) ?? '[]');
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

export function sonYaz(s: Son) {
  localStorage.setItem(ANAHTAR, JSON.stringify([s, ...sonlar().filter((x) => x.yol !== s.yol)].slice(0, 12)));
}

export function sonSil(yol: string) {
  localStorage.setItem(ANAHTAR, JSON.stringify(sonlar().filter((x) => x.yol !== yol)));
}
