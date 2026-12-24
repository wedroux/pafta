import { useState } from 'react';
import { useAnnotation, useAnnotationList, type Annotation } from '@embedpdf/react/annotation';
import { useInteraction, useInteractionState } from '@embedpdf/react/interaction';
import { measurementPlugin, useMeasurement, useMeasurementState, usePageScale, type CalibrationRequest } from '@embedpdf/react/measurement';
import { usePageList } from '@embedpdf/react/runtime';
import type { PdfMeasure } from '@embedpdf/engine-core';
import { useBaglam, type Arac, type Modul } from '../../modul';
import { disari } from '../../dosya';
import { Alan, Pencere, Secenek } from '../../ortak/Pencere';
import { uygula } from '../isaret/ayar';
import { ayarOku, ayarYaz, BIRIMLER, olcekYazisi, orandan, oranOku, sayiOku, uzunluktan, type Ayar } from './olcek';
import './stil.css';

const TURLER: Record<string, [ad: string, ne: string]> = {
  distance: ['Mesafe', 'Boyunca sürükle, sonra ölçünün duracağı yere tıkla.'],
  perimeter: ['Çevre', 'Köşeleri tıkla, çift tıklayınca biter.'],
  area: ['Alan', 'Köşeleri tıkla, çift tıklayınca biter.'],
};
const INTENT: Record<string, string> = { 'line-dimension': 'distance', 'polyline-dimension': 'perimeter', 'polygon-dimension': 'area' };
type Olcu = Annotation & { intent?: string; measure?: PdfMeasure | null };

/** Belgedeki ölçüler, sayfa sırasıyla. */
function useOlculer() {
  const hepsi = useAnnotationList() as readonly Olcu[];
  const sira = new Map(usePageList().map((s, i) => [s.ref.objectNumber, i + 1]));
  return hepsi.filter((a) => INTENT[a.intent ?? '']).map((a) => ({ a, tur: INTENT[a.intent!], sayfa: sira.get(a.page.objectNumber) ?? 0 })).sort((x, y) => x.sayfa - y.sayfa);
}

const useAraclar = (): Arac[] => {
  const isaret = useAnnotation();
  const etkilesim = useInteraction();
  const olcum = useMeasurement();
  const olculer = useOlculer();
  const { activeToolId } = useInteractionState();
  const olc = (id: string): Arac['yap'] => (b) => {
    const { source } = olcum.getPageScale(b.sayfa - 1);
    if (!olcum.canMeasure(b.sayfa - 1)) throw 'Bu belge kısıtlanmış, ölçü eklenemez.';
    if (source === 'foreign') throw 'Bu çizimin kendi ölçeği okunamadı. Ölçek ayarla ile yeniden ver.';
    uygula(isaret, id);
    etkilesim.activateTool(activeToolId === id ? 'pointer' : id);
  };
  return [
    { id: 'olc-mesafe', ad: 'Mesafe', ne: TURLER.distance[1], tus: 'Ö', es: 'ölç uzunluk boy cetvel', grup: 'Ölç', yap: olc('distance') },
    { id: 'olc-cevre', ad: 'Çevre', ne: TURLER.perimeter[1], es: 'ölç uzunluk', grup: 'Ölç', yap: olc('perimeter') },
    { id: 'olc-alan', ad: 'Alan', ne: TURLER.area[1], es: 'ölç yüzey metrekare', grup: 'Ölç', yap: olc('area') },
    { id: 'olcek', ad: 'Ölçek ayarla', ne: 'Çizimin ölçeği, birim ve basamak sayısı.', es: 'kalibre 1:50 birim', grup: 'Ölç', Pencere: Olcek },
    {
      id: 'olcu-tablo',
      ad: 'Ölçüleri Excel’e aktar',
      es: 'tablo xlsx ölçüm',
      grup: 'Ölç',
      yap: async (b) => {
        const satirlar = olculer.flatMap(({ a, tur, sayfa }) => {
          const o = olcum.getReadout(a.ref);
          const bicim = a.measure?.[tur === 'area' ? 'area' : 'distance']?.[0];
          if (!('value' in o) || !bicim) return [];
          const basamak = Math.round(Math.log10(bicim.precision ?? 100));
          return [[String(sayfa), TURLER[tur][0], o.value.toFixed(basamak).replace('.', ','), bicim.unit.trim(), olcekYazisi(a.measure)]];
        });
        if (!satirlar.length) throw 'Bu belgede ölçü yok. Önce Mesafe, Çevre ya da Alan ile ölç.';
        const { xlsx } = await import('../cikti/yaz');
        const yer = await disari(await xlsx([{ tur: 'tablo', satirlar: [['Sayfa', 'Tür', 'Değer', 'Birim', 'Ölçek'], ...satirlar] }], `${b.ad}-olculer`));
        if (yer) b.bildir(`${satirlar.length} ölçü yazıldı: ${yer}`);
      },
    },
  ];
};

function BirimAlanlari({ ayar, sec }: { ayar: Ayar; sec: (a: Ayar) => void }) {
  return (
    <>
      <Secenek ad="Birim" deger={ayar.birim} sec={(birim) => sec({ ...ayar, birim })} secenekler={BIRIMLER} />
      <Secenek ad="Virgülden sonra" deger={ayar.basamak} sec={(basamak) => sec({ ...ayar, basamak })} secenekler={[[0, '0'], [1, '1'], [2, '2'], [3, '3']]} />
    </>
  );
}
type Kapsam = 'sayfa' | 'belge';
const KAPSAM: [Kapsam, string][] = [
  ['sayfa', 'Bu sayfa'],
  ['belge', 'Bütün belge'],
];

/** Yazılamayan sayfa varsa sessiz geçilmez: yanlış ölçekle ölçmek, ölçememekten kötüdür. */
function useOlcekYaz() {
  const olcum = useMeasurement();
  return async (sayfa: number, kapsam: Kapsam, m: PdfMeasure) => {
    const r = await olcum.setScale(kapsam === 'belge' ? 'all' : sayfa, m);
    const n = r.filter((x) => x.scaleError || x.failed.length).length;
    if (n) throw `${n} sayfada ölçek değişmedi. Ctrl Z ile geri alabilirsin.`;
  };
}

function Olcek({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const olcum = useMeasurement();
  const olcekYaz = useOlcekYaz();
  const sayfalar = usePageList();
  const [ayar, setAyar] = useState(ayarOku);
  const [oran, setOran] = useState(() => {
    const y = olcekYazisi(olcum.getPageScale(b.sayfa - 1).measure as PdfMeasure | null);
    return oranOku(y) ? y : '1:1';
  });
  const [kapsam, setKapsam] = useState<Kapsam>('belge');
  const o = oranOku(oran);
  return (
    <Pencere
      baslik="Ölçek ayarla"
      ne="Var olan ölçüler de yeni ölçekle yeniden hesaplanır."
      dugme="Ayarla"
      kapat={kapat}
      pasif={!o}
      yap={async () => {
        if (!olcum.canCalibrate()) throw 'Bu belge kısıtlanmış, ölçek değiştirilemez.';
        await olcekYaz(b.sayfa - 1, kapsam, orandan(...o!, ayar, (sayfalar[b.sayfa - 1] as { userUnit?: number }).userUnit));
        ayarYaz(ayar);
        b.bildir(`Ölçek ${oran.replace(/\s/g, '')}, birim ${BIRIMLER.find(([x]) => x === ayar.birim)![1]}`);
      }}
    >
      <Alan ad="Ölçek (kâğıt : gerçek)">
        <input autoFocus value={oran} onChange={(e) => setOran(e.target.value)} onFocus={(e) => e.target.select()} placeholder="1:50" />
      </Alan>
      <div className="secenek olcek-hazir" role="group" aria-label="Hazır ölçekler">
        {['2:1', '1:1', '1:2', '1:5', '1:10', '1:50', '1:100'].map((x) => (
          <button key={x} type="button" aria-pressed={oran === x} onClick={() => setOran(x)}>
            {x}
          </button>
        ))}
      </div>
      <BirimAlanlari ayar={ayar} sec={setAyar} />
      <Secenek ad="Nereye" deger={kapsam} sec={setKapsam} secenekler={KAPSAM} />
      <p>
        Ölçeği bilmiyor musun, ya da çizim küçültülerek mi basılmış?{' '}
        <button
          type="button"
          className="baglanti"
          onClick={() => {
            kapat();
            olcum.startCalibration();
          }}
        >
          Boyunu bildiğin bir çizgiden bul
        </button>
      </p>
    </Pencere>
  );
}

function Kalibre({ istek }: { istek: CalibrationRequest }) {
  const b = useBaglam();
  const olcum = useMeasurement();
  const olcekYaz = useOlcekYaz();
  const sayfalar = usePageList();
  const [boy, setBoy] = useState('');
  const [ayar, setAyar] = useState(ayarOku);
  const [kapsam, setKapsam] = useState<Kapsam>('belge');
  const n = sayiOku(boy);
  return (
    <Pencere
      baslik="Bu çizgi gerçekte ne kadar?"
      ne="Ölçek bu boydan hesaplanır."
      dugme="Ölçeği ayarla"
      kapat={() => olcum.dismissCalibration()}
      pasif={!n}
      yap={async () => {
        const m = uzunluktan(istek.userSpaceLength, n!, ayar);
        await olcekYaz(sayfalar.findIndex((s) => s.ref.objectNumber === istek.page.objectNumber), kapsam, m);
        ayarYaz(ayar);
        b.bildir(`Ölçek ${olcekYazisi(m)} bulundu`);
      }}
    >
      <Alan ad="Gerçek boyu">
        <input autoFocus inputMode="decimal" value={boy} onChange={(e) => setBoy(e.target.value)} />
      </Alan>
      <BirimAlanlari ayar={ayar} sec={setAyar} />
      <Secenek ad="Nereye" deger={kapsam} sec={setKapsam} secenekler={KAPSAM} />
    </Pencere>
  );
}

/** Ölçerken ölçek hep görünür; yanlış ölçekle ölçüldüğü sonradan fark edilmesin. */
function Serit() {
  const b = useBaglam();
  const etkilesim = useInteraction();
  const { activeToolId } = useInteractionState();
  const istek = useMeasurementState((s) => s.calibrationRequest);
  const olcek = usePageScale(b.sayfa - 1);
  const tur = TURLER[activeToolId ?? ''];
  return (
    <>
      {(tur || activeToolId === 'calibrate') && (
        <div className="karart-serit olcum-serit" role="toolbar" aria-label="Ölçüm">
          <strong>{tur ? `${tur[0]}: ${tur[1]}` : 'Boyunu bildiğin çizginin üstünden sürükle.'}</strong>
          {tur && (
            <button onClick={() => b.arac('olcek')} title="Ölçek ayarla">
              Ölçek {olcekYazisi(olcek?.measure as PdfMeasure | null)}
              {olcek?.source === 'default' && ' (ayarlanmadı)'}
            </button>
          )}
          <button className="yazi" onClick={() => etkilesim.activateTool('pointer')}>
            Bitir
          </button>
        </div>
      )}
      {istek && <Kalibre istek={istek} />}
    </>
  );
}

export const olcum: Modul = {
  useAraclar,
  Sabit: Serit,
  eklentiler: [measurementPlugin({ defaultScale: orandan(1, 1, { birim: 'mm', basamak: 1 }) })],
};
