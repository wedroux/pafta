import { useEffect, useRef, useState } from 'react';
import { usePageEdit, usePageEditState } from '@embedpdf/react/page-edit';
import { PageView } from '@embedpdf/react/page-view';
import { RenderLayer } from '@embedpdf/react/render';
import { usePageList } from '@embedpdf/react/runtime';
import { useStage, useStageState } from '@embedpdf/react/stage';
import { useBaglam, type Baglam } from '../../modul';
import { useIslemler } from './islemler';
import './stil.css';

/** Sabit satır yüksekliği: 820 sayfada yalnız görünenler hesapla bulunup çizilir. */
const SATIR = 176;
const KUTU = { en: 128, boy: 148 };

const SIMGE = {
  sola: 'M5 13a7 7 0 1 0 2-4.900M7 3v5h5',
  saga: 'M19 13a7 7 0 1 1-2-4.900M17 3v5h-5',
  cogalt: 'M8 8h12v12H8zM16 8V4H4v12h4',
  sil: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  ekle: 'M6 3h9l4 4v14H6zM12.5 10v7M9 13.500h7',
  ayikla: 'M13 4H5v16h14v-6M13 11l7-7M14 4h6v6',
};

const Dugme = ({ ad, simge, ...p }: { ad: string; simge: keyof typeof SIMGE } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  // Fareyle basınca odak listede kalsın; ardından Delete ve ok tuşları çalışsın.
  <button type="button" className="ikon" aria-label={ad} title={ad} onMouseDown={(e) => e.preventDefault()} {...p}>
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={SIMGE[simge]} />
    </svg>
  </button>
);

export function SayfaPaneli() {
  const b = useBaglam();
  const pe = usePageEdit();
  const sayfalar = usePageList();
  const sahne = useStage();
  const { currentPageIndex } = useStageState();
  const secili = usePageEditState((s) => s.selected);
  const kume = new Set(secili.map((r) => r.objectNumber));
  const is = useIslemler();
  const liste = useRef<HTMLDivElement>(null);
  const [kaydirma, setKaydirma] = useState({ ust: 0, boy: 800 });
  /** Klavye imleci ve Shift seçiminin başladığı yer; sayfa nesne numarasıyla tutulur ki sıra değişince sayfayı izlesin. */
  const [imlec, setImlec] = useState<number | null>(null);
  const capa = useRef<number | null>(null);
  const [birakma, setBirakma] = useState<number | null>(null);
  const [ekleAcik, setEkleAcik] = useState(false);
  const surukleme = useRef<{ x: number; y: number; no: number; basladi: boolean; tek: boolean; sonY: number; yer: number; zaman?: number } | null>(null);

  const yeri = (no: number | null) => sayfalar.findIndex((s) => s.ref.objectNumber === no);
  const imlecYeri = yeri(imlec) >= 0 ? yeri(imlec) : currentPageIndex;
  const imlecNo = sayfalar[imlecYeri]?.ref.objectNumber;

  const gorunur = (i: number) => {
    const k = liste.current;
    if (!k) return;
    if (i * SATIR < k.scrollTop) k.scrollTop = i * SATIR;
    else if ((i + 1) * SATIR > k.scrollTop + k.clientHeight) k.scrollTop = (i + 1) * SATIR - k.clientHeight;
  };

  useEffect(() => {
    const k = liste.current!;
    const olc = () => setKaydirma({ ust: k.scrollTop, boy: k.clientHeight });
    const g = new ResizeObserver(olc);
    g.observe(k);
    k.addEventListener('scroll', olc, { passive: true });
    return () => {
      g.disconnect();
      k.removeEventListener('scroll', olc);
      clearInterval(surukleme.current?.zaman);
      // Panel kapalıyken görünmeyen bir seçime iş uygulanmasın.
      try {
        pe.select([]);
      } catch {
        /* belge kapanmış */
      }
    };
  }, [pe]);
  useEffect(() => {
    if (!surukleme.current) gorunur(currentPageIndex);
  }, [currentPageIndex]);

  const git = (i: number) => sahne.goToPage(i, { behavior: 'instant' });
  const aralik = (i: number) => {
    const a = yeri(capa.current) >= 0 ? yeri(capa.current) : imlecYeri;
    pe.select(sayfalar.slice(Math.min(a, i), Math.max(a, i) + 1).map((s) => s.ref));
  };
  const tekSec = (i: number) => {
    capa.current = sayfalar[i].ref.objectNumber;
    pe.select([sayfalar[i].ref]);
    git(i);
  };
  const degistir = (i: number) => {
    const no = sayfalar[i].ref.objectNumber;
    capa.current = no;
    pe.select(kume.has(no) ? secili.filter((r) => r.objectNumber !== no) : [...secili, sayfalar[i].ref]);
  };

  /** Fare konumunun düştüğü ara: 0 en üst, toplam en alt. */
  const araYeri = (y: number) => {
    const k = liste.current!;
    return Math.max(0, Math.min(sayfalar.length, Math.round((y - k.getBoundingClientRect().top + k.scrollTop) / SATIR)));
  };
  const birak = () => {
    clearInterval(surukleme.current?.zaman);
    surukleme.current = null;
    setBirakma(null);
  };

  const bas = (e: React.PointerEvent, i: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    liste.current!.focus({ preventScroll: true });
    const no = sayfalar[i].ref.objectNumber;
    setImlec(no);
    if (e.shiftKey) return aralik(i);
    if (e.ctrlKey) return degistir(i);
    // Seçili birine basıldıysa seçim sürüklemeye kalsın; yalnız tıklamaysa bırakınca teke iner.
    const tek = kume.has(no) && kume.size > 1;
    if (!tek) tekSec(i);
    surukleme.current = { x: e.clientX, y: e.clientY, no, basladi: false, tek, sonY: e.clientY, yer: i };
  };
  const oynat = (e: React.PointerEvent) => {
    const s = surukleme.current;
    if (!s) return;
    if (!s.basladi) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
      s.basladi = true;
      liste.current!.setPointerCapture(e.pointerId);
      // Kenara yaklaşınca liste kendiliğinden kayar.
      s.zaman = window.setInterval(() => {
        const r = liste.current!.getBoundingClientRect();
        const hiz = s.sonY < r.top + 40 ? -14 : s.sonY > r.bottom - 40 ? 14 : 0;
        if (!hiz) return;
        liste.current!.scrollTop += hiz;
        setBirakma((s.yer = araYeri(s.sonY)));
      }, 30);
    }
    s.sonY = e.clientY;
    setBirakma((s.yer = araYeri(e.clientY)));
  };
  const kalk = () => {
    const s = surukleme.current;
    if (!s) return;
    birak();
    if (s.basladi) void is.tasi(b, s.yer);
    else if (s.tek) tekSec(yeri(s.no));
  };

  const tus = (e: React.KeyboardEvent) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'a') {
      pe.select(sayfalar.map((s) => s.ref));
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown') {
      const yon = e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Home' ? -1 : 1;
      if (e.altKey) {
        const l = is.hedefler(b);
        if (!kume.size) pe.select(l.map((s) => s.ref));
        const k = yon < 0 ? Math.max(0, l[0].index - 1) : Math.min(sayfalar.length, l.at(-1)!.index + 2);
        void is.tasi(b, k).then(() => requestAnimationFrame(() => gorunur(Math.max(0, Math.min(sayfalar.length - 1, l[0].index + yon)))));
      } else {
        const adim = e.key.startsWith('Page') ? Math.max(1, Math.floor(kaydirma.boy / SATIR)) : e.key.startsWith('Arrow') ? 1 : sayfalar.length;
        const i = Math.max(0, Math.min(sayfalar.length - 1, imlecYeri + yon * adim));
        setImlec(sayfalar[i].ref.objectNumber);
        if (e.shiftKey) aralik(i);
        else if (!e.ctrlKey) tekSec(i);
        gorunur(i);
      }
    } else if (e.key === ' ') {
      degistir(imlecYeri);
    } else if (e.key === 'Enter') {
      git(imlecYeri);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      // İmleç silinen yere en yakın sayfada kalsın.
      const l = is.hedefler(b);
      const gidecek = new Set(l.map((s) => s.ref.objectNumber));
      const sonraki = sayfalar.slice(l[0].index).find((s) => !gidecek.has(s.ref.objectNumber)) ?? sayfalar.slice(0, l[0].index).at(-1);
      if (sonraki) setImlec(sonraki.ref.objectNumber);
      void is.sil(b);
    } else if (e.key === 'Escape') {
      if (surukleme.current) birak();
      else pe.select([]);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  const ekle = (is: (b: Baglam) => Promise<void>) => {
    setEkleAcik(false);
    liste.current!.focus({ preventScroll: true });
    void is(b);
  };

  const ilk = Math.max(0, Math.floor(kaydirma.ust / SATIR) - 2);
  const son = Math.min(sayfalar.length, Math.ceil((kaydirma.ust + kaydirma.boy) / SATIR) + 2);
  const neye = kume.size > 1 ? `${kume.size} sayfa seçili` : `Sayfa ${(kume.size ? yeri(secili[0].objectNumber) : currentPageIndex) + 1}`;

  return (
    <div className="sf">
      <div className="sf-serit" role="toolbar" aria-label="Sayfa işlemleri">
        <Dugme ad="Sola döndür" simge="sola" onClick={() => is.dondur(b, -90)} />
        <Dugme ad="Sağa döndür" simge="saga" onClick={() => is.dondur(b, 90)} />
        <Dugme ad="Çoğalt" simge="cogalt" onClick={() => is.cogalt(b)} />
        <Dugme ad="Sil" simge="sil" onClick={() => is.sil(b)} />
        <Dugme ad="Sayfa ekle" simge="ekle" aria-expanded={ekleAcik} onClick={() => setEkleAcik(!ekleAcik)} />
        <Dugme ad="Yeni belgeye ayıkla" simge="ayikla" onClick={() => is.ayikla(b)} />
        {ekleAcik && (
          <div
            className="sf-ekle"
            role="menu"
            aria-label="Sayfa ekle"
            onBlur={(e) => !e.currentTarget.parentElement!.contains(e.relatedTarget) && setEkleAcik(false)}
            onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), setEkleAcik(false))}
          >
            <button role="menuitem" autoFocus onClick={() => ekle(is.bosEkle)}>
              Boş sayfa
            </button>
            <button role="menuitem" onClick={() => ekle(is.dosyadanEkle)}>
              PDF ya da fotoğraftan
            </button>
          </div>
        )}
      </div>
      <p className="sf-neye" aria-live="polite">
        {neye}
      </p>
      <div
        ref={liste}
        className="sf-liste"
        role="listbox"
        aria-label="Sayfalar"
        aria-multiselectable
        aria-activedescendant={imlecNo ? `sf-${imlecNo}` : undefined}
        tabIndex={0}
        onKeyDown={tus}
        onPointerMove={oynat}
        onPointerUp={kalk}
        onPointerCancel={birak}
      >
        <div style={{ height: sayfalar.length * SATIR, position: 'relative' }}>
          {sayfalar.slice(ilk, son).map((s) => {
            const no = s.ref.objectNumber;
            const [en, boy] = s.rotation % 180 ? [s.size.height, s.size.width] : [s.size.width, s.size.height];
            const olcek = Math.min(KUTU.en / en, KUTU.boy / boy);
            return (
              <div
                key={no}
                id={`sf-${no}`}
                className="sf-oge"
                role="option"
                aria-selected={kume.has(no)}
                aria-current={s.index === currentPageIndex ? 'page' : undefined}
                aria-label={`Sayfa ${s.index + 1}`}
                aria-posinset={s.index + 1}
                aria-setsize={sayfalar.length}
                data-imlec={no === imlecNo || undefined}
                style={{ top: s.index * SATIR, height: SATIR }}
                onPointerDown={(e) => bas(e, s.index)}
              >
                <div className="sf-kutu">
                  {/* Küçük resme basış sayfa araçlarına (kalem, seçim) gitmesin. */}
                  <PageView page={s.ref} width={s.size.width * olcek} className="sf-resim">
                    <RenderLayer tiles={false} annotations formFields />
                  </PageView>
                </div>
                <span>{s.index + 1}</span>
              </div>
            );
          })}
          {birakma !== null && <div className="sf-cizgi" style={{ top: Math.max(0, birakma * SATIR - 1) }} />}
        </div>
      </div>
    </div>
  );
}
