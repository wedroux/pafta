import { useSyncExternalStore } from 'react';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { useAnnotation, type AnnotationDraft } from '@embedpdf/react/annotation';
import { useSelection, useSelectionState } from '@embedpdf/react/selection';
import { usePageList } from '@embedpdf/react/runtime';
import type { PageRef } from '@embedpdf/core';
import { useBaglam, type Arac, type Baglam, type Modul } from '../../modul';
import './stil.css';

const DILLER = ['Türkçe', 'İngilizce', 'Almanca', 'Fransızca', 'İspanyolca', 'İtalyanca'];
const MODELLER: [string, string][] = [
  ['claude-sonnet-5-6', 'Sonnet 5.6'],
  ['claude-haiku-5-5', 'Haiku 5.5, hızlı'],
  ['claude-opus-5-6', 'Opus 5.6, titiz'],
];
/** Tek seferde bundan uzunu gönderilmez: abonelik limiti bir yanlış tıkla gitmesin. */
const SINIR = 15000;
const KISISEL = /kimlik|pasaport|transkript|dekont|özgeçmiş|maaş|bordro|sözleşme|hastane|epikriz|(^|[^a-zçğıöşü])cv([^a-zçğıöşü]|$)/;

type Yer = { page: PageRef; x: number; y: number };
type Durum = { kaynak: string; nereden: string; yer: Yer | null; sonuc: string; sonucDili: string; hata: string; suruyor: boolean; onayBekliyor: boolean };
const BOS: Durum = { kaynak: '', nereden: '', yer: null, sonuc: '', sonucDili: '', hata: '', suruyor: false, onayBekliyor: false };

// Panel kapanıp açılınca çeviri kaybolmasın diye durum belge başına burada tutulur.
const durumlar = new Map<string, Durum>();
const onayli = new Set<string>();
/** Aynı metin aynı dile ikinci kez sorulmaz. */
const bellek = new Map<string, string>();
let ayar = (() => {
  try {
    const a = JSON.parse(localStorage.getItem('pafta-ceviri')!);
    if (DILLER.includes(a.dil) && MODELLER.some(([m]) => m === a.model)) return a as { dil: string; model: string };
  } catch {
    /* ilk kullanım ya da bozuk kayıt */
  }
  return { dil: DILLER[0], model: MODELLER[0][0] };
})();
const dinleyen = new Set<() => void>();
let surum = 0;
const duyur = () => (surum++, dinleyen.forEach((f) => f()));
const useDepo = () => useSyncExternalStore((f) => (dinleyen.add(f), () => dinleyen.delete(f)), () => surum);
const yaz = (id: string, d: Partial<Durum>) => (durumlar.set(id, { ...(durumlar.get(id) ?? BOS), ...d }), duyur());

let siradaki = 0;
const sor = (metin: string): Promise<string> => {
  if (isTauri()) return invoke<string>('cevir', { metin, ...ayar });
  const test = import.meta.env.DEV && (globalThis as { __cevir?: (o: object) => Promise<string> }).__cevir;
  return test ? test({ metin, ...ayar }) : Promise.reject('Çeviri yalnız Pafta PDF uygulamasında çalışır.');
};

async function cevir(b: Pick<Baglam, 'belgeId' | 'dosya'>, yeni?: Pick<Durum, 'kaynak' | 'nereden' | 'yer'>) {
  const id = b.belgeId;
  if (yeni) yaz(id, { ...BOS, ...yeni });
  const { kaynak } = durumlar.get(id) ?? BOS;
  if (!kaynak) return;
  if (kaynak.length > SINIR) return yaz(id, { hata: 'Bu bölüm tek seferde çevrilemeyecek kadar uzun. Daha kısa bir yer seç.' });
  if (KISISEL.test(b.dosya.ad.toLocaleLowerCase('tr')) && !onayli.has(id)) return yaz(id, { onayBekliyor: true });
  const { dil } = ayar;
  const anahtar = JSON.stringify([kaynak, ayar]);
  const ben = ++siradaki;
  // Aynı anda tek çeviri: yenisi başlayınca öteki belgelerdeki yarım kalan iş de durur.
  for (const [k, d] of durumlar) if (d.suruyor) durumlar.set(k, { ...d, suruyor: false });
  yaz(id, { suruyor: true, hata: '', onayBekliyor: false });
  try {
    const sonuc = bellek.get(anahtar) ?? (await sor(kaynak));
    bellek.set(anahtar, sonuc);
    if (ben === siradaki) yaz(id, { sonuc, sonucDili: dil, suruyor: false });
  } catch (h) {
    console.warn(h);
    if (ben === siradaki) yaz(id, { hata: typeof h === 'string' ? h : 'Çeviri olmadı, yeniden dene.', suruyor: false });
  }
}
function durdur(id: string) {
  siradaki++;
  if (isTauri()) void invoke('cevir_dur');
  yaz(id, { suruyor: false });
}

/** Sayfanın yazısı, paragrafları birleşmiş hâlde. */
async function sayfaYazisi(b: Baglam) {
  const { yapiCikar } = await import('../cikti/yapi');
  const { duzYazi } = await import('../cikti/yaz');
  const { bloklar } = await yapiCikar(b, [b.sayfa], { resim: false, ilerle: () => {}, iptal: new AbortController().signal });
  return new TextDecoder().decode(duzYazi(bloklar, '')[0].veri).trim();
}

function useCevir() {
  const secim = useSelection();
  const sayfalar = usePageList();
  return {
    secimi: async (b: Baglam) => {
      const kaynak = (await secim.readText()).replaceAll('\u00a0', ' ').trim();
      const aralik = secim.getRange();
      b.panel('ceviri');
      if (!kaynak) return;
      const bas = Math.max(0, aralik ? sayfalar.findIndex((s) => s.ref.objectNumber === aralik.start.page.objectNumber) : b.sayfa - 1);
      const kutu = secim.listRects(bas)[0];
      await cevir(b, { kaynak, nereden: `Seçtiğin yer, sayfa ${bas + 1}`, yer: { page: sayfalar[bas].ref, x: Math.max(4, (kutu?.x ?? 28) - 24), y: kutu?.y ?? 24 } });
    },
    sayfayi: async (b: Baglam) => {
      b.panel('ceviri');
      const yer = { page: sayfalar[b.sayfa - 1].ref, x: 12, y: 24 };
      const nereden = `Sayfa ${b.sayfa}`;
      try {
        await cevir(b, { kaynak: await sayfaYazisi(b), nereden, yer });
      } catch (h) {
        yaz(b.belgeId, { ...BOS, nereden, hata: typeof h === 'string' ? h : 'Sayfanın yazısı okunamadı.' });
      }
    },
  };
}

const useAraclar = (): Arac[] => {
  const { secimi, sayfayi } = useCevir();
  const { hasSelection } = useSelectionState();
  return [
    { id: 'cevir', ad: 'Seçimi çevir', ne: 'Seçili metni yan panelde çevirir.', tus: 'Ç', es: 'çeviri tercüme translate ingilizce türkçe almanca', grup: 'Çevir', yap: (b) => (hasSelection ? secimi(b) : b.panel('ceviri')) },
    { id: 'sayfa-cevir', ad: 'Bu sayfayı çevir', ne: 'Yalnız açık sayfanın yazısı gönderilir.', es: 'çeviri tercüme translate', grup: 'Çevir', yap: sayfayi },
  ];
};

function Panel() {
  useDepo();
  const b = useBaglam();
  const isaret = useAnnotation();
  const { sayfayi } = useCevir();
  const d = durumlar.get(b.belgeId) ?? BOS;
  const ayarla = (y: Partial<typeof ayar>) => {
    ayar = { ...ayar, ...y };
    localStorage.setItem('pafta-ceviri', JSON.stringify(ayar));
    duyur();
  };
  const notaEkle = async () => {
    const { page, x, y } = d.yer!;
    const taslak = { subtype: 'text', rect: { x, y, width: 20, height: 20 }, contents: d.sonuc } as unknown as AnnotationDraft;
    try {
      await isaret.create(page, taslak, undefined, { tool: 'note' });
      b.bildir('Çeviri, sayfaya not olarak eklendi.');
    } catch {
      b.bildir('Bu belgeye not eklenemiyor.');
    }
  };
  return (
    <div className="ceviri">
      <h2>Çeviri</h2>
      <label className="alan">
        <span>Hangi dile</span>
        <select value={ayar.dil} onChange={(e) => ayarla({ dil: e.target.value })}>
          {DILLER.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label className="alan">
        <span>Model</span>
        <select value={ayar.model} onChange={(e) => ayarla({ model: e.target.value })}>
          {MODELLER.map(([m, ad]) => (
            <option key={m} value={m}>
              {ad}
            </option>
          ))}
        </select>
      </label>
      {d.suruyor ? (
        <button className="ceviri-is" onClick={() => durdur(b.belgeId)}>
          Durdur
        </button>
      ) : (
        <button className="ceviri-is" onClick={() => void sayfayi(b)}>
          Bu sayfayı çevir
        </button>
      )}
      {d.onayBekliyor && (
        <div role="alert" className="ceviri-uyari">
          Bu dosyanın adı kişisel bir belgeye benziyor. Metin Claude’a gönderilecek.
          <button
            className="baglanti"
            onClick={() => {
              onayli.add(b.belgeId);
              void cevir(b);
            }}
          >
            Yine de çevir
          </button>
        </div>
      )}
      <div aria-live="polite">
        {d.nereden && <p>{d.suruyor ? `${d.nereden} çevriliyor…` : d.nereden}</p>}
        {d.hata && (
          <p className="hata" role="alert">
            {d.hata}
          </p>
        )}
        {d.sonuc && !d.suruyor && <div className="ceviri-sonuc">{d.sonuc}</div>}
      </div>
      {d.sonuc && !d.suruyor && (
        <div className="ceviri-dugmeler">
          <button onClick={() => void navigator.clipboard.writeText(d.sonuc).then(() => b.bildir('Çeviri kopyalandı.'))}>Kopyala</button>
          {d.yer && <button onClick={() => void notaEkle()}>Not olarak ekle</button>}
          {d.sonucDili !== ayar.dil && <button onClick={() => void cevir(b)}>{ayar.dil + (ayar.dil.endsWith('e') ? 'ye' : 'ya')} çevir</button>}
        </div>
      )}
      {!d.nereden && <p>Metni seçip Ç’ye bas ya da açık sayfayı çevir.</p>}
      <p className="ceviri-not">Yalnız seçtiğin yer ya da açık sayfa, Claude aboneliğin üzerinden gönderilir.</p>
    </div>
  );
}

export const ceviri: Modul = {
  useAraclar,
  paneller: [{ id: 'ceviri', ad: 'Çeviri', simge: 'cevir', Bilesen: Panel }],
};
