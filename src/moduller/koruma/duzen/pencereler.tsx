import { useState, type ReactNode } from 'react';
import type { PDFDocument } from '@cantoo/pdf-lib';
import { useBaglam } from '../../../modul';
import { sayfaAraligi } from '../../../ortak/aralik';
import { Alan, Pencere, Secenek } from '../../../ortak/Pencere';
import { dosyalarSec } from '../../../dosya';
import { kisitDenetle, motorda, nefes, sayfaListesi } from '../belge';
import { TUM_IZINLER } from '../../../ortak/pdflib';
import { bilgiEkle, filigranEkle, kirpGeriAl, kirpMm, KUTULAR, numaraEkle, yaprakDiz, type Filigran, type Kenarlar, type Secim, type Yaprak, type Yer } from './ciz';
import { icerikKutusu } from './kutu';
import { Onizleme } from './Onizleme';

/** Aralık kutusu yazılırken yarım kalabilir; o sırada önizleme boş kalır, onaylarken hata görünür. */
const coz = (aralik: string, toplam: number) => {
  try {
    return sayfaAraligi(aralik, toplam);
  } catch {
    return [];
  }
};

const secimi = (sayfalar: number[]): Secim => sayfalar.map((n) => ({ sira: n - 1, gercek: n }));
const tekli = (gercek: number): Secim => [{ sira: 0, gercek }];

/** Belgeyi pdf-lib ile değiştirip yeni belge olarak açar; parola korunur. */
function useYaz() {
  const b = useBaglam();
  return async (ek: string, is: (d: PDFDocument, veri: Uint8Array) => Promise<PDFDocument | void>) => {
    const veri = await kisitDenetle(b);
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const sifre = b.dosya.sifre;
    let doc = await PDFDocument.load(veri, { password: sifre, updateMetadata: false });
    doc = (await is(doc, veri)) ?? doc;
    if (sifre) doc.encrypt({ userPassword: sifre, ownerPassword: sifre, permissions: TUM_IZINLER });
    b.yeniBelge(`${b.ad}-${ek}`, await doc.save({ updateFieldAppearances: false }), sifre);
  };
}

const Aralik = ({ deger, yaz }: { deger: string; yaz: (s: string) => void }) => (
  <Alan ad="Sayfalar">
    <input type="text" value={deger} placeholder="Hepsi (ör. 1-3, 7)" onChange={(e) => yaz(e.target.value)} />
  </Alan>
);

const Sayi = ({ ad, deger, yaz, en = 0, cok }: { ad: string; deger: number; yaz: (n: number) => void; en?: number; cok?: number }) => (
  <Alan ad={ad}>
    <input type="number" min={en} max={cok} value={Number.isNaN(deger) ? '' : deger} onChange={(e) => yaz(e.target.valueAsNumber)} />
  </Alan>
);

const Onay = ({ deger, yaz, children }: { deger: boolean; yaz: (b: boolean) => void; children: ReactNode }) => (
  <label className="karart-onay">
    <input type="checkbox" checked={deger} onChange={(e) => yaz(e.target.checked)} />
    {children}
  </label>
);

/** Sol sütunda ayarlar, sağda önizleme. */
const Duzen = ({ onizleme, children }: { onizleme: ReactNode; children: ReactNode }) => (
  <div className="duzen">
    <div className="duzen-ayar">{children}</div>
    {onizleme}
  </div>
);

/** Önizlenen sayfa: açık sayfa seçimin içindeyse o, değilse seçimin ilki. */
const bakilan = (sayfalar: number[], acik: number) => (sayfalar.includes(acik) ? acik : sayfalar[0]);

export function NumaraPenceresi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const yaz = useYaz();
  const [yer, setYer] = useState<Yer>('alt-orta');
  const [bicim, setBicim] = useState<'n' | 'n/t' | 'sayfa'>('n');
  const [bas, setBas] = useState(1);
  const [atla, setAtla] = useState(false);
  const [aralik, setAralik] = useState('');
  const sec = (l: number[]) => l.filter((n) => !atla || n !== 1);
  const sayfalar = sec(coz(aralik, b.toplam));
  const o = { yer, bicim, bas: bas || 0 };
  const sirasi = (n: number) => sayfalar.indexOf(n);
  const n = bakilan(sayfalar, b.sayfa);
  const yap = () =>
    yaz('numarali', async (doc) => {
      const l = sec(sayfaAraligi(aralik, b.toplam));
      if (!l.length) throw 'Numara verilecek sayfa yok.';
      await numaraEkle(doc, secimi(l), o, sirasi, l.length);
    });
  return (
    <Pencere baslik="Sayfa numarası ekle" kapat={kapat} dugme="Numaraları ekle" yap={yap}>
      <Duzen
        onizleme={<Onizleme sayfalar={n ? [n - 1] : []} anahtar={JSON.stringify([o, sayfalar.length])} yap={(d) => numaraEkle(d, tekli(n), o, sirasi, sayfalar.length)} />}
      >
        <Alan ad="Yer">
          <select value={yer} onChange={(e) => setYer(e.target.value as Yer)}>
            <option value="alt-orta">Altta ortada</option>
            <option value="alt-sag">Altta sağda</option>
            <option value="alt-sol">Altta solda</option>
            <option value="ust-orta">Üstte ortada</option>
            <option value="ust-sag">Üstte sağda</option>
            <option value="ust-sol">Üstte solda</option>
          </select>
        </Alan>
        <Secenek ad="Biçim" deger={bicim} sec={setBicim} secenekler={[['n', '12'], ['n/t', '12 / 40'], ['sayfa', 'Sayfa 12']]} />
        <Sayi ad="Kaçtan başlasın" deger={bas} yaz={setBas} />
        <Aralik deger={aralik} yaz={setAralik} />
        <Onay deger={atla} yaz={setAtla}>
          İlk sayfayı atla
        </Onay>
      </Duzen>
    </Pencere>
  );
}

const KUTU_ADI: Record<Yer, string> = { 'ust-sol': 'Üst sol', 'ust-orta': 'Üst orta', 'ust-sag': 'Üst sağ', 'alt-sol': 'Alt sol', 'alt-orta': 'Alt orta', 'alt-sag': 'Alt sağ' };

export function BilgiPenceresi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const yaz = useYaz();
  const [kutular, setKutular] = useState<Partial<Record<Yer, string>>>({});
  const [aralik, setAralik] = useState('');
  const n = bakilan(coz(aralik, b.toplam), b.sayfa);
  const bilgi = { toplam: b.toplam, dosya: b.ad };
  return (
    <Pencere
      baslik="Üst ve alt bilgi"
      ne="{sayfa}, {toplam}, {tarih} ve {dosya} yerine değeri yazılır."
      kapat={kapat}
      dugme="Bilgileri ekle"
      pasif={!KUTULAR.some((k) => kutular[k]?.trim())}
      yap={() => yaz('bilgili', (doc) => bilgiEkle(doc, secimi(sayfaAraligi(aralik, b.toplam)), kutular, bilgi))}
    >
      <Duzen onizleme={<Onizleme sayfalar={n ? [n - 1] : []} anahtar={JSON.stringify(kutular)} yap={(d) => bilgiEkle(d, tekli(n), kutular, bilgi)} />}>
        {KUTULAR.map((k) => (
          <Alan key={k} ad={KUTU_ADI[k]}>
            <input type="text" value={kutular[k] ?? ''} onChange={(e) => setKutular((s) => ({ ...s, [k]: e.target.value }))} />
          </Alan>
        ))}
        <Aralik deger={aralik} yaz={setAralik} />
      </Duzen>
    </Pencere>
  );
}

export function FiligranPenceresi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const yaz = useYaz();
  const [tur, setTur] = useState<'metin' | 'resim'>('metin');
  const [metin, setMetin] = useState('TASLAK');
  const [resim, setResim] = useState<{ ad: string; veri: Uint8Array } | null>(null);
  const [saydamlik, setSaydamlik] = useState(25);
  const [boy, setBoy] = useState(70);
  const [egim, setEgim] = useState(45);
  const [alta, setAlta] = useState<'ust' | 'alt'>('ust');
  const [renk, setRenk] = useState<Filigran['renk']>('gri');
  const [aralik, setAralik] = useState('');
  const n = bakilan(coz(aralik, b.toplam), b.sayfa);
  const hazir = tur === 'metin' ? !!metin.trim() : !!resim;
  const o: Filigran = { metin: metin.trim(), resim: tur === 'resim' ? (resim?.veri ?? null) : null, saydamlik: saydamlik / 100, boy, egim, alta: alta === 'alt', renk };
  const resimSec = async () => {
    const [d] = await dosyalarSec('resim', false);
    if (d) setResim({ ad: d.ad, veri: new Uint8Array(await d.veri()) });
  };
  const kaydirak = (ad: string, deger: number, yazDeger: (n: number) => void, en: number, cok: number, birim: string) => (
    <Alan ad={`${ad}: ${deger}${birim}`}>
      <input type="range" aria-label={ad} min={en} max={cok} value={deger} onChange={(e) => yazDeger(+e.target.value)} />
    </Alan>
  );
  return (
    <Pencere
      baslik="Filigran"
      kapat={kapat}
      dugme="Filigranı ekle"
      pasif={!hazir}
      yap={() => yaz('filigranli', (doc) => filigranEkle(doc, secimi(sayfaAraligi(aralik, b.toplam)), o))}
    >
      <Duzen
        onizleme={
          <Onizleme
            sayfalar={n ? [n - 1] : []}
            anahtar={JSON.stringify([tur, o.metin, resim?.ad, saydamlik, boy, egim, alta, renk])}
            yap={async (d) => {
              if (hazir) await filigranEkle(d, tekli(n), o);
            }}
          />
        }
      >
        <Secenek ad="Tür" deger={tur} sec={setTur} secenekler={[['metin', 'Yazı'], ['resim', 'Resim']]} />
        {tur === 'metin' ? (
          <>
            <Alan ad="Yazı">
              <input type="text" value={metin} onChange={(e) => setMetin(e.target.value)} />
            </Alan>
            <Secenek ad="Renk" deger={renk} sec={setRenk} secenekler={[['gri', 'Gri'], ['kirmizi', 'Kırmızı'], ['mavi', 'Mavi']]} />
          </>
        ) : (
          <button type="button" className="komut" onClick={resimSec}>
            {resim ? resim.ad : 'Resim seç (PNG ya da JPG)'}
          </button>
        )}
        {kaydirak('Görünürlük', saydamlik, setSaydamlik, 5, 100, '%')}
        {kaydirak('Boy', boy, setBoy, 10, 100, '%')}
        {kaydirak('Eğim', egim, setEgim, -90, 90, '°')}
        <Secenek ad="Yeri" deger={alta} sec={setAlta} secenekler={[['ust', 'Yazının üstünde'], ['alt', 'Altında']]} />
        {alta === 'alt' && <p className="duzen-not">Arka planı boyalı sayfada (taramalarda) alttaki filigran görünmez.</p>}
        <Aralik deger={aralik} yaz={setAralik} />
      </Duzen>
    </Pencere>
  );
}

export function KirpPenceresi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const yaz = useYaz();
  const [kip, setKip] = useState<'mm' | 'oto' | 'geri'>('mm');
  const [k, setK] = useState<Kenarlar>({ ust: 10, alt: 10, sol: 10, sag: 10 });
  const [aralik, setAralik] = useState('');
  const [durum, setDurum] = useState<string | null>(null);
  const n = bakilan(coz(aralik, b.toplam), b.sayfa);
  const temiz: Kenarlar = { ust: k.ust || 0, alt: k.alt || 0, sol: k.sol || 0, sag: k.sag || 0 };

  /** Kenarları `veri` üzerinde bulup `doc` sayfalarına uygular. */
  const otomatik = (doc: PDFDocument, veri: Uint8Array, secim: Secim, sifre: string | undefined) =>
    motorda(veri, sifre, async (d) => {
      for (const [i, { sira }] of secim.entries()) {
        if (i % 10 === 9) {
          setDurum(`${i + 1} / ${secim.length} sayfaya bakıldı`);
          await nefes();
        }
        const c = await icerikKutusu(d, sira);
        if (c) doc.getPages()[sira].setCropBox(c.left, c.bottom, c.right - c.left, c.top - c.bottom);
      }
      setDurum(null);
    });

  const uygula = async (doc: PDFDocument, veri: Uint8Array, secim: Secim, sifre: string | undefined) => {
    if (kip === 'geri') kirpGeriAl(doc, secim);
    else if (kip === 'mm') kirpMm(doc, secim, temiz);
    else await otomatik(doc, veri, secim, sifre);
  };

  return (
    <Pencere
      baslik="Kırp"
      ne="Kırpılan kısım yalnız gizlenir, dosyada durur. Gizli bilgi için Karart kullan."
      kapat={kapat}
      dugme={kip === 'geri' ? 'Kırpmayı geri al' : 'Sayfaları kırp'}
      yap={() => yaz(kip === 'geri' ? 'tam' : 'kirpik', (doc, veri) => uygula(doc, veri, secimi(sayfaAraligi(aralik, b.toplam)), b.dosya.sifre))}
    >
      <Duzen
        onizleme={
          <Onizleme
            sayfalar={n ? [n - 1] : []}
            anahtar={JSON.stringify([kip, temiz])}
            // Önizlemede belge tek sayfalıktır; boş kenar o sayfanın kendi baytlarında aranır.
            yap={async (d) => uygula(d, await d.save({ updateFieldAppearances: false }), tekli(n), undefined)}
          />
        }
      >
        <Secenek ad="Nasıl" deger={kip} sec={setKip} secenekler={[['mm', 'Elle'], ['oto', 'Boş kenarları bul'], ['geri', 'Geri al']]} />
        {kip === 'mm' && (
          <div className="duzen-ikili">
            <Sayi ad="Üstten (mm)" deger={k.ust} yaz={(v) => setK({ ...k, ust: v })} />
            <Sayi ad="Alttan (mm)" deger={k.alt} yaz={(v) => setK({ ...k, alt: v })} />
            <Sayi ad="Soldan (mm)" deger={k.sol} yaz={(v) => setK({ ...k, sol: v })} />
            <Sayi ad="Sağdan (mm)" deger={k.sag} yaz={(v) => setK({ ...k, sag: v })} />
          </div>
        )}
        {kip === 'oto' && <p className="duzen-not">Her sayfa, üzerinde bir şey olan kutuya göre ayrı ayrı kırpılır.</p>}
        {kip === 'geri' && <p className="duzen-not">Seçilen sayfaların gizlenmiş kenarları yeniden görünür.</p>}
        <Aralik deger={aralik} yaz={setAralik} />
        {durum && <p role="status">{durum}</p>}
      </Duzen>
    </Pencere>
  );
}

export function YaprakPenceresi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const [n, setN] = useState<Yaprak['n']>(2);
  const [yon, setYon] = useState<Yaprak['yon']>('yatay');
  const [cerceve, setCerceve] = useState(true);
  const [aralik, setAralik] = useState('');
  const sayfalar = coz(aralik, b.toplam);
  const o: Yaprak = { n, yon, cerceve };
  const yap = async () => {
    const l = sayfaAraligi(aralik, b.toplam);
    const veri = await kisitDenetle(b);
    const sifre = b.dosya.sifre;
    const duz = await motorda(veri, sifre, async (d) => {
      const s = await sayfaListesi(d);
      return d.pages.extract(
        l.map((i) => s[i - 1].ref),
        { flatten: { usage: 'display' } },
      );
    });
    const { PDFDocument } = await import('@cantoo/pdf-lib');
    const doc = await yaprakDiz(await PDFDocument.load(duz, { password: sifre, updateMetadata: false }), o);
    if (sifre) doc.encrypt({ userPassword: sifre, ownerPassword: sifre, permissions: TUM_IZINLER });
    b.yeniBelge(`${b.ad}-${n}li`, await doc.save(), sifre);
  };
  const ilk = sayfalar.slice(0, n).map((x) => x - 1);
  return (
    <Pencere
      baslik="Bir yaprağa birkaç sayfa"
      ne="A4 kâğıda dizilir. İşaretler ve form değerleri sayfaya basılır; bağlantılar ve içindekiler bu kopyada olmaz."
      kapat={kapat}
      dugme="Yaprakları oluştur"
      yap={yap}
    >
      <Duzen onizleme={<Onizleme sayfalar={ilk} duz anahtar={JSON.stringify(o)} yap={(d) => yaprakDiz(d, o)} />}>
        <Secenek
          ad="Yaprak başına"
          deger={n}
          sec={(v) => {
            setN(v);
            setYon(v === 2 || v === 6 ? 'yatay' : 'dikey');
          }}
          secenekler={[[2, '2'], [4, '4'], [6, '6'], [9, '9']]}
        />
        <Secenek ad="Kâğıt" deger={yon} sec={setYon} secenekler={[['dikey', 'Dikey'], ['yatay', 'Yatay']]} />
        <Onay deger={cerceve} yaz={setCerceve}>
          İnce çerçeve çiz
        </Onay>
        <Aralik deger={aralik} yaz={setAralik} />
        <p className="duzen-not">{sayfalar.length ? `${sayfalar.length} sayfa, ${Math.ceil(sayfalar.length / n)} yaprak.` : ''}</p>
      </Duzen>
    </Pencere>
  );
}
