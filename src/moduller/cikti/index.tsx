import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBaglam, type Arac, type Baglam, type Modul } from '../../modul';
import { disari } from '../../dosya';
import { sayfaAraligi } from '../../ortak/aralik';
import { kisitDenetle } from '../koruma/belge';
import { Alan, Secenek } from '../../ortak/Pencere';
import type { Duzey } from './kucult';
import type { Ilerle } from './yapi';
import { BelgeBilgisi } from './bilgi';
import './stil.css';

type Bicim = 'docx' | 'md' | 'txt' | 'xlsx' | 'csv' | 'png';
type Calisma = { ilerle: Ilerle; iptal: AbortSignal };

const BICIMLER: { id: Bicim; kisa: string; ad: string; ne: string; es: string }[] = [
  { id: 'docx', kisa: 'Word', ad: 'Word (.docx)', ne: 'Başlık, liste ve tablolarıyla.', es: 'docx' },
  { id: 'md', kisa: 'Markdown', ad: 'Markdown (.md)', ne: 'Not uygulamaları için sade biçim.', es: 'md obsidian' },
  { id: 'txt', kisa: 'Metin', ad: 'Düz metin (.txt)', ne: 'Yalnız yazı, biçimsiz.', es: 'txt yazı' },
  { id: 'xlsx', kisa: 'Excel', ad: 'Excel (.xlsx)', ne: 'Yalnız tablolar, her biri ayrı sayfada.', es: 'xlsx tablo' },
  { id: 'csv', kisa: 'CSV', ad: 'CSV (.csv)', ne: 'Yalnız tablolar, noktalı virgülle ayrılmış.', es: 'tablo' },
  { id: 'png', kisa: 'PNG', ad: 'PNG resim', ne: 'Her sayfa ayrı resim.', es: 'görsel fotoğraf resim' },
];

/** Uzun iş penceresi: ilerlemeyi gösterir ve iptal edilebilir. `calis` false dönerse pencere açık kalır. */
function IsPenceresi(o: { baslik: string; ne: string; dugme: string; kapat: () => void; calis: (c: Calisma) => Promise<boolean>; children: ReactNode }) {
  const [durum, setDurum] = useState<string | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const iptal = useRef<AbortController | null>(null);
  const vazgec = useRef<HTMLButtonElement>(null);
  useEffect(() => () => iptal.current?.abort(), []);
  const kapat = () => {
    iptal.current?.abort();
    o.kapat();
  };
  const baslat = async () => {
    const d = (iptal.current = new AbortController());
    setHata(null);
    setDurum('Hazırlanıyor');
    vazgec.current?.focus();
    try {
      const bitti = await o.calis({ iptal: d.signal, ilerle: (i, n) => setDurum(`Hazırlanıyor, ${i}/${n}`) });
      if (bitti && !d.signal.aborted) return o.kapat();
    } catch (h) {
      if (d.signal.aborted) return;
      console.warn(h);
      setHata(typeof h === 'string' ? h : 'Olmadı. Belge olduğu gibi duruyor.');
    }
    setDurum(null);
  };
  return (
    <div
      className="perde"
      onPointerDown={(e) => e.target === e.currentTarget && !durum && kapat()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') kapat();
        if (!e.ctrlKey) e.stopPropagation();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={o.baslik}
        className="pencere cikti"
        onSubmit={(e) => {
          e.preventDefault();
          if (!durum) void baslat();
        }}
      >
        <header>
          <strong>{o.baslik}</strong>
          <p>{o.ne}</p>
        </header>
        <fieldset disabled={!!durum}>{o.children}</fieldset>
        {hata && (
          <p className="hata" role="alert">
            {hata}
          </p>
        )}
        <footer>
          <span role="status">{durum}</span>
          <button ref={vazgec} type="button" className="yazi" onClick={kapat}>
            {durum ? 'İptal' : 'Vazgeç'}
          </button>
          <button className="dolu" autoFocus disabled={!!durum}>
            {o.dugme}
          </button>
        </footer>
      </form>
    </div>
  );
}

async function aktar(b: Baglam, bicim: Bicim, nolar: number[], o: { resim: boolean; dpi: number } & Calisma) {
  let dosyalar;
  let metinsiz = 0;
  if (bicim === 'png') dosyalar = await (await import('./png')).png(b, nolar, o.dpi, o);
  else {
    const { yapiCikar } = await import('./yapi');
    const yapi = await yapiCikar(b, nolar, { ...o, resim: o.resim && (bicim === 'md' || bicim === 'docx') });
    metinsiz = yapi.metinsiz;
    const yaz = await import('./yaz');
    if ((bicim === 'xlsx' || bicim === 'csv') && !yaz.tablolar(yapi.bloklar).length) throw 'Bu sayfalarda tablo bulunamadı.';
    if (!yapi.bloklar.length) throw 'Bu sayfalarda aktarılacak metin bulunamadı.';
    dosyalar =
      bicim === 'docx'
        ? await (await import('./word')).word(yapi.bloklar, b.ad)
        : await { md: yaz.markdown, txt: yaz.duzYazi, csv: yaz.csv, xlsx: yaz.xlsx }[bicim](yapi.bloklar, b.ad);
  }
  o.iptal.throwIfAborted();
  const yer = await disari(dosyalar, b.ad);
  if (yer === null) return false;
  b.bildir(`${dosyalar.length > 1 ? `${dosyalar.length} dosya yazıldı: ${yer}` : `${yer} hazır`}${metinsiz ? `. ${metinsiz} sayfa taranmış, metni alınamadı.` : ''}`);
  return true;
}

function Aktar({ ilk, kapat }: { ilk: Bicim; kapat: () => void }) {
  const b = useBaglam();
  const [bicim, setBicim] = useState(ilk);
  const [aralik, setAralik] = useState('');
  const [resim, setResim] = useState(true);
  const [dpi, setDpi] = useState(150);
  const secili = BICIMLER.find((x) => x.id === bicim)!;
  return (
    <IsPenceresi baslik="Dışa aktar" ne={secili.ne} dugme={`${secili.kisa} olarak kaydet`} kapat={kapat} calis={(c) => aktar(b, bicim, sayfaAraligi(aralik, b.toplam), { resim, dpi, ...c })}>
      <Secenek ad="Biçim" deger={bicim} sec={setBicim} secenekler={BICIMLER.map((x) => [x.id, x.kisa])} />
      <Alan ad="Sayfalar">
        <input value={aralik} onChange={(e) => setAralik(e.target.value)} placeholder={`Tümü (${b.toplam} sayfa). Örnek: 1-3, 7`} />
      </Alan>
      {(bicim === 'docx' || bicim === 'md') && (
        <label className="onay">
          <input type="checkbox" checked={resim} onChange={(e) => setResim(e.target.checked)} />
          Resimleri de koy
        </label>
      )}
      {bicim === 'png' && <Secenek ad="Çözünürlük" deger={dpi} sec={setDpi} secenekler={[[150, '150 dpi'], [300, '300 dpi']]} />}
    </IsPenceresi>
  );
}

const boyut = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);

function Kucult({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const [duzey, setDuzey] = useState<Duzey>('orta');
  const calis = async (c: Calisma) => {
    const once = (await kisitDenetle(b)).length;
    // motor burada yüklenir: motor.ts modülleri içeri aldığından baştan almak döngü kurar.
    const [{ motor }, { pdfLibAc, pdfLibYaz }] = await Promise.all([import('../../motor'), import('../../ortak/pdflib')]);
    const doc = await pdfLibAc(b);
    await (await import('./kucult')).kucult(doc, duzey, c);
    const veri = await pdfLibYaz(doc, b.dosya.sifre);
    c.iptal.throwIfAborted();
    // Birkaç kilobaytlık kazanç için yeni belge açmaya değmez.
    if (once - veri.length < Math.max(4096, once * 0.02)) throw `Bu dosya zaten küçük (${boyut(once)}).`;
    const deneme = await motor.open({ kind: 'bytes', bytes: veri.slice() }, b.dosya.sifre ? { password: b.dosya.sifre } : undefined);
    const sayfa = (await deneme.pages.list()).pageCount;
    await deneme.close();
    if (sayfa !== b.toplam) throw 'Küçültülen dosya doğrulanamadı. Belge olduğu gibi duruyor.';
    c.iptal.throwIfAborted();
    b.yeniBelge(`${b.ad} (küçük)`, veri, b.dosya.sifre);
    b.bildir(`${boyut(once)} → ${boyut(veri.length)}, %${Math.round(100 - (100 * veri.length) / once)} küçüldü. Kaydedince diske yazılır.`);
    return true;
  };
  return (
    <IsPenceresi baslik="Dosyayı küçült" ne="Sonuç yeni belge olarak açılır. Yazılar keskin ve seçilebilir kalır." dugme="Küçült" kapat={kapat} calis={calis}>
      <Secenek ad="Düzey" deger={duzey} sec={setDuzey} secenekler={[['hafif', 'Hafif'], ['orta', 'Orta'], ['guclu', 'Güçlü']]} />
      <p className="not">{{ hafif: 'Resimler baskıya uygun kalır.', orta: 'Ekranda ve çıktıda iyi görünür.', guclu: 'En küçük dosya; resimler belirgin yumuşar.' }[duzey]}</p>
    </IsPenceresi>
  );
}

// Pencere bileşenleri sabit kalmalı; her çizimde yeniden kurulursa içindekiler sıfırlanır.
const PENCERELER = Object.fromEntries(BICIMLER.map((x) => [x.id, (o: { kapat: () => void }) => <Aktar ilk={x.id} {...o} />]));
const Genel = (o: { kapat: () => void }) => <Aktar ilk="docx" {...o} />;

const ARACLAR: Arac[] = [
  { id: 'disa-aktar', ad: 'Dışa aktar', ne: 'Word, Markdown, metin, Excel, CSV ya da PNG.', es: 'çevir dönüştür kaydet export', tus: 'Ctrl E', grup: 'Dışa aktar', Pencere: Genel },
  ...BICIMLER.map((x): Arac => ({ id: `disa-${x.id}`, ad: x.ad, es: `${x.es} dışa aktar çevir`, grup: 'Dışa aktar', yerinde: true, Pencere: PENCERELER[x.id] })),
  { id: 'kucult', ad: 'Dosyayı küçült', ne: 'Resimleri sıkıştırır, yazılar bozulmaz.', es: 'sıkıştır boyut azalt', grup: 'Dışa aktar', Pencere: Kucult },
  { id: 'belge-bilgisi', ad: 'Belge bilgisi', ne: 'Başlık, yazar, konu; program adı ve tarihler.', es: 'özellikler üst veri metadata yazar başlık', grup: 'Belge', Pencere: BelgeBilgisi },
];

function Kisayol() {
  const b = useBaglam();
  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'e') return;
      e.preventDefault();
      if (!document.querySelector('[aria-modal=true]')) b.arac('disa-aktar');
    };
    addEventListener('keydown', t);
    return () => removeEventListener('keydown', t);
  }, [b.arac]);
  return null;
}

export const cikti: Modul = {
  useAraclar: () => ARACLAR,
  Sabit: Kisayol,
};
