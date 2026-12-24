import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnnotation, useAnnotationList, useAnnotationState, type Annotation } from '@embedpdf/react/annotation';
import { useInteraction } from '@embedpdf/react/interaction';
import { useStage } from '@embedpdf/react/stage';
import { useCapability, usePageList } from '@embedpdf/react/runtime';
import { aracTuru } from './ayar';
import { Yardim } from './motor';
import { sayfaMetni, type Okuyucu } from './metin';
import { Im, type Ad } from './Simge';

const TURLER: Record<string, { ad: string; simge: Ad; suzgec: string }> = {
  highlight: { ad: 'Vurgu', simge: 'vurgu', suzgec: 'Vurgu' },
  underline: { ad: 'Altı çizili', simge: 'altcizgi', suzgec: 'Vurgu' },
  strikeout: { ad: 'Üstü çizili', simge: 'ustu', suzgec: 'Vurgu' },
  squiggly: { ad: 'Dalgalı çizgi', simge: 'dalgali', suzgec: 'Vurgu' },
  note: { ad: 'Not', simge: 'not', suzgec: 'Not' },
  'free-text': { ad: 'Metin kutusu', simge: 'metin', suzgec: 'Not' },
  ink: { ad: 'Kalem çizimi', simge: 'kalem', suzgec: 'Çizim' },
  arrow: { ad: 'Ok', simge: 'ok', suzgec: 'Çizim' },
  line: { ad: 'Çizgi', simge: 'cizgi', suzgec: 'Çizim' },
  square: { ad: 'Kutu', simge: 'kutu', suzgec: 'Çizim' },
  circle: { ad: 'Daire', simge: 'daire', suzgec: 'Çizim' },
  polygon: { ad: 'Çokgen', simge: 'cizgi', suzgec: 'Çizim' },
  polyline: { ad: 'Kırık çizgi', simge: 'cizgi', suzgec: 'Çizim' },
  distance: { ad: 'Mesafe', simge: 'olcu', suzgec: 'Çizim' },
  perimeter: { ad: 'Çevre', simge: 'olcu', suzgec: 'Çizim' },
  area: { ad: 'Alan', simge: 'olcu', suzgec: 'Çizim' },
  stamp: { ad: 'Damga ya da imza', simge: 'imza', suzgec: 'Çizim' },
  caret: { ad: 'Ekleme işareti', simge: 'metin', suzgec: 'Not' },
  'file-attachment': { ad: 'Ek dosya', simge: 'not', suzgec: 'Not' },
};
const SUZGECLER = ['Hepsi', 'Vurgu', 'Not', 'Çizim'];

type Kayit = Annotation & { contents?: string | null; quadPoints?: unknown; rect?: { x: number; y: number; origin?: { x: number; y: number } }; reply?: unknown };

export function IsaretPaneli() {
  const isaret = useAnnotation();
  const hepsi = useAnnotationList();
  const { status, selected } = useAnnotationState();
  const sahne = useStage();
  const etkilesim = useInteraction();
  const sayfalar = usePageList();
  const yardim = useCapability(Yardim);
  const [suzgec, setSuzgec] = useState('Hepsi');
  const okuyucu = useRef<Okuyucu>(new Map()).current;

  const satirlar = useMemo(() => {
    const sira = new Map(sayfalar.map((s, i) => [s.ref.objectNumber, i]));
    return (hepsi as Kayit[])
      .flatMap((a) => {
        const tur = TURLER[aracTuru(a as never)];
        // Yanıtlar ana notun parçasıdır; listede ayrı satır olmaz.
        return tur && !a.reply ? [{ a, tur, sayfa: sira.get(a.page.objectNumber) ?? 0 }] : [];
      })
      .sort((x, y) => x.sayfa - y.sayfa);
  }, [hepsi, sayfalar]);
  const gorunen = satirlar.filter((s) => suzgec === 'Hepsi' || s.tur.suzgec === suzgec);
  const secili = new Set(selected.map((s) => JSON.stringify(s.ref)));

  const git = (a: Kayit) => {
    etkilesim.activateTool('pointer');
    sahne.reveal(a.page, { rect: a.rect as never, behavior: 'instant' });
    isaret.selection.select([a.ref]);
  };

  return (
    <>
      <h2>İşaretler</h2>
      <div className="secenek suzgec" role="radiogroup" aria-label="Tür süzgeci">
        {SUZGECLER.map((s) => (
          <button key={s} role="radio" aria-checked={suzgec === s} onClick={() => setSuzgec(s)}>
            {s}
          </button>
        ))}
      </div>
      {status === 'loading' && <p>Okunuyor…</p>}
      {status === 'ready' && !gorunen.length && <p>{satirlar.length ? 'Bu türde işaret yok.' : 'Bu belgede işaret yok.'}</p>}
      <ul className="isaret-listesi">
        {gorunen.map(({ a, tur, sayfa }) => {
          const anahtar = JSON.stringify(a.ref);
          return (
            <li key={anahtar} className="satir" aria-current={secili.has(anahtar)}>
              <button onClick={() => git(a)}>
                <span title={tur.ad}>
                  <Im ad={tur.simge} boy={17} />
                </span>
                <span>
                  <OnIzleme a={a} ad={tur.ad} okuyucu={okuyucu} />
                </span>
                <small>{sayfa + 1}</small>
              </button>
              <button className="satir-sil" aria-label={`Sil: ${tur.ad}, sayfa ${sayfa + 1}`} title="Sil" onClick={() => yardim.grupla('pafta.sil', () => void isaret.delete(a.ref).catch(() => {}))}>
                <Im ad="sil" boy={15} />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Notu, yoksa altındaki metnin ilk satırı. Sayfa metni yalnız satır görünür olunca okunur. */
function OnIzleme({ a, ad, okuyucu }: { a: Kayit; ad: string; okuyucu: Okuyucu }) {
  const yardim = useCapability(Yardim);
  const not = a.contents?.trim().split(/\r?\n|\r/)[0];
  const [metin, setMetin] = useState('');
  const yer = useRef<HTMLSpanElement>(null);
  const dortgen = !not && a.quadPoints;
  useEffect(() => {
    if (!dortgen) return;
    let iptal = false;
    const g = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      g.disconnect();
      sayfaMetni(yardim.belge, okuyucu, a).then(
        (m) => !iptal && setMetin(m),
        () => {},
      );
    });
    g.observe(yer.current!);
    return () => {
      iptal = true;
      g.disconnect();
    };
  }, [dortgen, yardim, okuyucu]);
  return <span ref={yer}>{not || metin || <em>{ad}</em>}</span>;
}
