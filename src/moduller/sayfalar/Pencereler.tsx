import { useState } from 'react';
import { usePageEdit } from '@embedpdf/react/page-edit';
import { usePageList } from '@embedpdf/react/runtime';
import { disari } from '../../dosya';
import { useBaglam } from '../../modul';
import { sayfaAraligi } from '../../ortak/aralik';
import { Alan, Pencere, Secenek } from '../../ortak/Pencere';
import { BirlestirPenceresi } from './BirlestirPenceresi';
import { koru, useIslemler } from './islemler';

type Kapat = { kapat: () => void };

/** [1,2,3,7] → "1-3, 7". */
const araliklar = (l: number[]) =>
  l.reduce<number[][]>((g, n) => (g.length && g.at(-1)![1] === n - 1 ? (g.at(-1)![1] = n) : g.push([n, n]), g), []).map(([a, z]) => (a === z ? `${a}` : `${a}-${z}`)).join(', ');

export function AyiklaPenceresi({ kapat }: Kapat) {
  const b = useBaglam();
  const pe = usePageEdit();
  const sayfalar = usePageList();
  const { hedefler } = useIslemler();
  const [metin, setMetin] = useState(() => araliklar(hedefler(b).map((s) => s.index + 1)));
  return (
    <Pencere
      baslik="Sayfa ayıkla"
      ne="Yazdığın sayfalar, yazdığın sırayla yeni bir belge olur. Bu belge değişmez."
      kapat={kapat}
      dugme="Sayfaları ayıkla"
      pasif={!metin.trim()}
      yap={async () => {
        const refs = sayfaAraligi(metin, sayfalar.length).map((n) => sayfalar[n - 1].ref);
        b.yeniBelge(`${b.ad} ayıklanan`, await koru(await pe.extract(refs), b.dosya.sifre), b.dosya.sifre);
      }}
    >
      <Alan ad={`Sayfalar (1-${sayfalar.length})`}>
        <input autoFocus value={metin} onChange={(e) => setMetin(e.target.value)} onFocus={(e) => e.target.select()} placeholder="1-3, 7" />
      </Alan>
    </Pencere>
  );
}

function parcalar(yol: 'her' | 'yerden', metin: string, toplam: number): [number, number][] {
  let baslar: number[];
  if (yol === 'her') {
    const n = Number(metin);
    if (!Number.isInteger(n) || n < 1) throw 'Kaç sayfada bir bölüneceğini sayıyla yaz.';
    baslar = Array.from({ length: Math.ceil(toplam / n) }, (_, i) => i * n + 1);
  } else {
    if (!metin.trim()) throw 'Yeni parçanın başlayacağı sayfaları yaz. Örnek: 11, 25';
    baslar = [...new Set([1, ...sayfaAraligi(metin, toplam)])].sort((a, z) => a - z);
  }
  if (baslar.length < 2) throw 'Bu ayarla belge bölünmüyor.';
  return baslar.map((a, i) => [a, (baslar[i + 1] ?? toplam + 1) - 1]);
}

export function BolPenceresi({ kapat }: Kapat) {
  const b = useBaglam();
  const pe = usePageEdit();
  const sayfalar = usePageList();
  const [yol, setYol] = useState<'her' | 'yerden'>('her');
  const [metin, setMetin] = useState('10');
  const [biten, setBiten] = useState<string | null>(null);
  const ad = ([a, z]: [number, number]) => `${b.ad} ${a === z ? a : `${a}-${z}`}.pdf`;
  let ozet = '';
  try {
    const l = parcalar(yol, metin, sayfalar.length);
    ozet = `${l.length} dosya: ${ad(l[0])}, ${ad(l[1])}${l.length > 2 ? ' …' : ''}`;
  } catch (h) {
    ozet = String(h);
  }
  return (
    <Pencere
      baslik="Böl"
      ne="Belge parçalara ayrılıp klasöre yazılır. Bu belge değişmez."
      kapat={kapat}
      dugme="Parçaları kaydet"
      yap={async () => {
        const l = parcalar(yol, metin, sayfalar.length);
        const dosyalar: { ad: string; veri: Uint8Array }[] = [];
        for (const [i, p] of l.entries()) {
          setBiten(`${i + 1} / ${l.length} parça hazırlanıyor`);
          const veri = await pe.extract(sayfalar.slice(p[0] - 1, p[1]).map((s) => s.ref));
          dosyalar.push({ ad: ad(p), veri: await koru(veri, b.dosya.sifre) });
        }
        const yer = await disari(dosyalar, b.ad);
        if (yer) b.bildir(`${dosyalar.length} dosya yazıldı: ${yer}`);
      }}
    >
      <Secenek
        ad="Nasıl bölünsün"
        deger={yol}
        sec={(y) => (setYol(y), setMetin(y === 'her' ? '10' : ''))}
        secenekler={[
          ['her', 'Her N sayfada bir'],
          ['yerden', 'Verdiğim sayfalardan'],
        ]}
      />
      <Alan ad={yol === 'her' ? 'Her parçada kaç sayfa' : 'Yeni parça şu sayfalardan başlasın'}>
        <input autoFocus value={metin} onChange={(e) => setMetin(e.target.value)} onFocus={(e) => e.target.select()} inputMode="numeric" placeholder="11, 25" />
      </Alan>
      <p className="bl-ozet" aria-live="polite">
        {biten ?? ozet}
      </p>
    </Pencere>
  );
}

export function BirlestirBelgede({ kapat }: Kapat) {
  const b = useBaglam();
  const pe = usePageEdit();
  const sayfalar = usePageList();
  const acik = {
    ad: `${b.ad}.pdf`,
    // Parolalı belgenin baytları parolalı gelir; motorun ayıkladığı kopya parolasızdır.
    veri: async () => (b.dosya.sifre ? await pe.extract(sayfalar.map((s) => s.ref)) : await b.veri()).slice().buffer as ArrayBuffer,
  };
  return (
    <BirlestirPenceresi
      ilk={[acik]}
      kapat={kapat}
      bitti={(ad, veri) => void koru(veri, b.dosya.sifre).then((v) => b.yeniBelge(ad, v, b.dosya.sifre))}
    />
  );
}
