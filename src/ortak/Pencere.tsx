import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

type Ozellik = {
  baslik: string;
  ne?: string;
  kapat: () => void;
  /** Dolu düğmenin yazısı; `yap` hata fırlatırsa pencere açık kalır ve hata görünür. */
  dugme?: string;
  yap?: () => unknown;
  pasif?: boolean;
  sinif?: string;
  /** Sürerken Vazgeç'in yerine Durdur çıkar; durunca `yap` hata fırlatmalıdır. */
  dur?: () => void;
  /** Sürerken altta görünen kısa ilerleme yazısı. */
  durum?: string;
  children?: ReactNode;
};

/** Bütün araç pencereleri bu kalıptadır: başlık, alanlar, Vazgeç ve tek dolu düğme. Enter onaylar, Escape kapatır. */
export function Pencere({ baslik, ne, kapat, dugme, yap, pasif, sinif, dur, durum, children }: Ozellik) {
  const [suruyor, setSuruyor] = useState(false);
  const [hata, setHata] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!form.current!.contains(document.activeElement)) form.current!.focus();
  }, []);
  // Belgeden dinlenir: odaklı düğme silinince de Escape çalışır.
  useEffect(() => {
    const t = (e: KeyboardEvent) => e.key === 'Escape' && !suruyor && kapat();
    document.addEventListener('keydown', t);
    return () => document.removeEventListener('keydown', t);
  }, [suruyor, kapat]);
  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    if (!yap || suruyor || pasif) return;
    setSuruyor(true);
    setHata(null);
    try {
      await yap();
      kapat();
    } catch (h) {
      console.warn(h);
      setHata(typeof h === 'string' ? h : 'Olmadı. Belge olduğu gibi duruyor.');
      setSuruyor(false);
    }
  };
  return (
    <div
      className="perde"
      onPointerDown={(e) => e.target === e.currentTarget && !suruyor && kapat()}
    >
      <form ref={form} tabIndex={-1} role="dialog" aria-modal="true" aria-label={baslik} className={sinif ? `pencere ${sinif}` : 'pencere'} onSubmit={gonder}>
        <header>
          <strong>{baslik}</strong>
          {ne && <p>{ne}</p>}
        </header>
        {children}
        {hata && (
          <p className="hata" role="alert">
            {hata}
          </p>
        )}
        <footer>
          {suruyor && durum && (
            <span className="durum" role="status">
              {durum}
            </span>
          )}
          <button type="button" className="yazi" disabled={suruyor && !dur} onClick={suruyor ? dur : kapat}>
            {!yap ? 'Kapat' : suruyor && dur ? 'Durdur' : 'Vazgeç'}
          </button>
          {yap && (
            <button className="dolu" disabled={suruyor || pasif}>
              {suruyor ? 'Hazırlanıyor' : dugme}
            </button>
          )}
        </footer>
      </form>
    </div>
  );
}

export const Alan = ({ ad, children }: { ad: string; children: ReactNode }) => (
  <label className="alan">
    <span>{ad}</span>
    {children}
  </label>
);

/** Yan yana iki ila beş seçenekten biri. */
export function Secenek<T extends string | number>({ ad, deger, sec, secenekler }: { ad: string; deger: T; sec: (d: T) => void; secenekler: [T, string][] }) {
  return (
    <div className="alan" role="radiogroup" aria-label={ad}>
      <span>{ad}</span>
      <div className="secenek">
        {secenekler.map(([d, y]) => (
          <button key={d} type="button" role="radio" aria-checked={d === deger} onClick={() => sec(d)}>
            {y}
          </button>
        ))}
      </div>
    </div>
  );
}
