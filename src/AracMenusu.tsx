import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GRUPLAR, useBaglam, type Arac, type Grup } from './modul';
import { Simge, type SimgeAdi } from './Simge';

/** Her grup üst barda hangi düğmenin altında. `Record` olduğu için yeni bir grup menüsüz kalamaz. */
const DUGME: Record<Grup, string> = {
  Sayfalar: 'Sayfalar',
  Çalış: 'Çalış',
  Çevir: 'Çalış',
  İşaretle: 'Çalış',
  Ölç: 'Ölç',
  'İmzala ve doldur': 'İmzala',
  'Sayfa düzeni': 'Düzen',
  Koru: 'Koru',
  'Dışa aktar': 'Aktar',
  Görünüm: 'Görünüm',
  Belge: 'Aktar',
};
/** İş sırasıyla soldaki düğmeler; Görünüm sağda, yakınlaştırmanın yanında durur. */
export const IS_SIRASI = [...new Set(GRUPLAR.map((g) => DUGME[g]))].filter((d) => d !== 'Görünüm');

type Ozellik = {
  ad: string;
  /** Verilirse menüde önce bu düğmelerin adları durur, yanında yalnız seçilenin araçları. */
  konular?: readonly string[];
  araclar: Arac[];
  /** Açık menünün adı; bardaki düğmeler bunu paylaşır. */
  acik: string | null;
  ac: (ad: string | null) => void;
  /** Verilirse düğme yazı yerine simge olur. */
  simge?: SimgeAdi;
};

/** Üst bardaki bir düğme ve hemen altında açılan menüsü. */
export function AracMenusu({ ad, konular, araclar, acik, ac, simge }: Ozellik) {
  const { arac } = useBaglam();
  const dugme = useRef<HTMLButtonElement>(null);
  const kutu = useRef<HTMLDivElement>(null);
  const sondan = useRef(false);
  const bekleyen = useRef(0);
  const [konu, setKonu] = useState(konular?.[0] ?? ad);
  const secili = acik === ad;
  const bolumler = GRUPLAR.filter((g) => DUGME[g] === konu)
    .map((g) => [g, araclar.filter((a) => a.grup === g && !a.yerinde)] as const)
    .filter(([, l]) => l.length);
  const konuda = () => !!document.activeElement?.matches('[data-konu]');
  /** Odağın bulunduğu sütun: konular ya da araçlar. */
  const ogeler = (konulardan = konuda()) => [...kutu.current!.querySelectorAll<HTMLElement>(konulardan ? '[data-konu]' : '[role=menuitem]:not([data-konu])')];
  const kapat = () => {
    ac(null);
    dugme.current!.focus();
  };

  useLayoutEffect(() => {
    if (!secili) return;
    const d = dugme.current!.getBoundingClientRect();
    const k = kutu.current!;
    k.style.left = '0px';
    k.style.top = `${d.bottom + 5}px`;
    k.style.maxHeight = `${innerHeight - d.bottom - 13}px`;
    k.style.left = `${Math.max(8, Math.min(d.left, innerWidth - k.offsetWidth - 8))}px`;
    (k.querySelector<HTMLElement>('[data-konu][aria-expanded=true]') ?? ogeler().at(sondan.current ? -1 : 0))?.focus();
    sondan.current = false;
  }, [secili]);

  useEffect(() => {
    if (!secili) return;
    const disari = (e: PointerEvent) => {
      const t = e.target as Element;
      if (kutu.current!.contains(t) || t.closest('[data-menu]')) return;
      ac(null);
      // Belgenin üstüne boşa tıklamak yalnız menüyü kapatır, odak düğmede kalır.
      if (t.matches('.arac-menusu-alani')) {
        e.preventDefault();
        dugme.current!.focus();
      }
    };
    // Pencere daralınca düğme saklanabilir; menü sahipsiz kalmasın.
    const boyut = () => ac(null);
    addEventListener('pointerdown', disari, true);
    addEventListener('resize', boyut);
    return () => {
      removeEventListener('pointerdown', disari, true);
      removeEventListener('resize', boyut);
    };
  }, [secili, ac]);

  const tus = (e: React.KeyboardEvent) => {
    if (!secili) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      e.stopPropagation();
      sondan.current = e.key === 'ArrowUp';
      return ac(ad);
    }
    // Ctrl kısayolları çalışsın, menü yoldan çekilsin.
    if (e.ctrlKey) return void (e.key !== 'Control' && kapat());
    // Sayfa çevirme ve harf kısayolları menü açıkken çalışmasın.
    e.stopPropagation();
    const l = ogeler();
    const i = l.indexOf(document.activeElement as HTMLElement);
    const git = { ArrowDown: (i + 1) % l.length, ArrowUp: i <= 0 ? l.length - 1 : i - 1, Home: 0, End: l.length - 1 }[e.key];
    if (git !== undefined) {
      e.preventDefault();
      l[git].focus();
      if (konuda()) setKonu(l[git].dataset.konu!);
    } else if (konuda() ? e.key === 'ArrowRight' : konular && e.key === 'ArrowLeft') {
      e.preventDefault();
      if (konuda()) ogeler(false)[0].focus();
      else kutu.current!.querySelector<HTMLElement>('[data-konu][aria-expanded=true]')!.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const yan = [...document.querySelectorAll<HTMLElement>('header.ust [data-menu]')].filter((x) => x.getClientRects().length);
      ac(yan[(yan.indexOf(dugme.current!) + (e.key === 'ArrowRight' ? 1 : -1) + yan.length) % yan.length].dataset.menu!);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      kapat();
    }
  };

  /** Fare araçlara giderken yolundaki konulara değer; üstünde biraz durulunca geçilir. */
  const ustunde = (k: string | null) => {
    clearTimeout(bekleyen.current);
    if (k && k !== konu) bekleyen.current = window.setTimeout(() => setKonu(k), 110);
  };
  useEffect(() => () => clearTimeout(bekleyen.current), [secili]);

  return (
    <div className="menu-kabi" onKeyDown={tus}>
      <button
        ref={dugme}
        data-menu={ad}
        className={simge ? 'ikon menu-oku' : 'menu-dugme'}
        aria-haspopup="menu"
        aria-expanded={secili}
        aria-label={simge ? ad : undefined}
        title={simge ? ad : undefined}
        onClick={() => ac(secili ? null : ad)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && acik && !secili && ac(ad)}
      >
        {simge ? <Simge ad={simge} boy={14} /> : ad}
      </button>
      {secili && (
        <>
          <div className="arac-menusu-alani" />
          <div ref={kutu} className={konular ? 'arac-menusu konulu' : 'arac-menusu'} role="menu" aria-label={ad}>
            {konular && (
              <div className="konular" role="none">
                {konular.map((k) => (
                  <button
                    key={k}
                    data-konu={k}
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={k === konu}
                    tabIndex={-1}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && ustunde(k)}
                    onPointerLeave={() => ustunde(null)}
                    onClick={(e) => {
                      ustunde(null);
                      setKonu(k);
                      // Enter ya da Boşluk: odakla gelinen konunun araçları zaten yanda.
                      if (!e.detail) ogeler(false)[0].focus();
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            )}
            <div role={konular && 'menu'} aria-label={konular && konu}>
              {bolumler.map(([g, l]) => (
                <section key={g} role="group" aria-label={g}>
                  {bolumler.length > 1 && <h2 aria-hidden>{g}</h2>}
                  {l.map((a) => (
                    <button
                      key={a.id}
                      role="menuitem"
                      tabIndex={-1}
                      title={a.ne}
                      onClick={() => {
                        kapat();
                        arac(a.id);
                      }}
                    >
                      {a.ad}
                      {a.tus && <kbd>{a.tus}</kbd>}
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
