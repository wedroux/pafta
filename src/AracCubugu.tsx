import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Simge } from './Simge';

export type Kenar = 'alt' | 'sol' | 'sag' | 'ust';
/** `oran`: kenar boyunca yeri, 0 baş, 1 son. Pencere boyu değişince de çubuk içeride kalır. */
type Yer = { kenar: Kenar; oran: number };
const ANAHTAR = 'pafta-cubuk';
const BOSLUK = 18;
const sinirla = (x: number) => Math.min(1, Math.max(0, x));

function oku(): Yer {
  try {
    const y = JSON.parse(localStorage.getItem(ANAHTAR)!);
    if (['alt', 'sol', 'sag', 'ust'].includes(y.kenar) && y.oran >= 0 && y.oran <= 1) return y;
  } catch {
    /* ilk açılış ya da bozuk kayıt */
  }
  return { kenar: 'alt', oran: 0.5 };
}

export function useCubuk() {
  const [yer, setYer] = useState(oku);
  return {
    yer,
    koy: (y: Yer) => {
      setYer(y);
      localStorage.setItem(ANAHTAR, JSON.stringify(y));
    },
  };
}

/** Tutamaktan sürüklenir; imlece en yakın kenara yapışır, yan kenarlarda dikey olur. */
export function AracCubugu({ yer, koy, children }: ReturnType<typeof useCubuk> & { children: ReactNode }) {
  const cubuk = useRef<HTMLElement>(null);
  const imlec = useRef<{ x: number; y: number } | null>(null);
  const [tasiniyor, setTasiniyor] = useState(false);
  const dikey = yer.kenar === 'sol' || yer.kenar === 'sag';

  /** Tutamak imlecin altında kalacak oranı bulur. */
  const oranBul = (dik: boolean) => {
    const a = cubuk.current!.parentElement!.getBoundingClientRect();
    const c = cubuk.current!.getBoundingClientRect();
    const t = cubuk.current!.firstElementChild!.getBoundingClientRect();
    const [bas, boy, cb, tb, p] = dik ? [a.top, a.height, c.height, t.height, imlec.current!.y] : [a.left, a.width, c.width, t.width, imlec.current!.x];
    const yol = boy - 2 * BOSLUK - cb;
    return yol > 0 ? sinirla((p - bas - BOSLUK - tb / 2) / yol) : 0.5;
  };
  const tasi = (x: number, y: number) => {
    imlec.current = { x, y };
    const a = cubuk.current!.parentElement!.getBoundingClientRect();
    const uzak: [Kenar, number][] = [
      ['alt', a.bottom - y],
      ['ust', y - a.top],
      ['sol', x - a.left],
      ['sag', a.right - x],
    ];
    const kenar = uzak.reduce((e, k) => (k[1] < e[1] ? k : e))[0];
    koy({ kenar, oran: oranBul(kenar === 'sol' || kenar === 'sag') });
  };
  // Yön değişince çubuğun boyu da değişir; yeni boyla yeniden hizala.
  useLayoutEffect(() => {
    if (imlec.current) koy({ kenar: yer.kenar, oran: oranBul(dikey) });
  }, [dikey]);

  const birak = () => {
    imlec.current = null;
    setTasiniyor(false);
  };

  return (
    <div className="cubuk-alani">
      <nav ref={cubuk} className="araclar" aria-label="Araçlar" data-kenar={yer.kenar} data-tasiniyor={tasiniyor || undefined} style={{ '--o': yer.oran } as React.CSSProperties}>
        <button
          className="tutamak"
          aria-label="Araç çubuğunu taşı"
          title="Sürükle: kenarlara taşı. Çift tık: alta al"
          onPointerDown={(e) => {
            if (e.button) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            imlec.current = { x: e.clientX, y: e.clientY };
            setTasiniyor(true);
          }}
          onPointerMove={(e) => imlec.current && tasi(e.clientX, e.clientY)}
          onPointerUp={birak}
          onPointerCancel={birak}
          onDoubleClick={() => koy({ kenar: 'alt', oran: 0.5 })}
          onKeyDown={(e) => {
            const kenar = ({ ArrowLeft: 'sol', ArrowRight: 'sag', ArrowUp: 'ust', ArrowDown: 'alt' } as Record<string, Kenar>)[e.key];
            if (!kenar) return;
            e.preventDefault();
            e.stopPropagation();
            koy({ kenar, oran: 0.5 });
          }}
        >
          <Simge ad="tutamak" boy={18} />
        </button>
        {children}
      </nav>
    </div>
  );
}
