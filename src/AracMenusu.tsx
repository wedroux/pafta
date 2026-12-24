import { useEffect, useRef } from 'react';
import { GRUPLAR, useBaglam, type Arac } from './modul';

/** Bütün araçlar, gruplu ve tek bakışta. Klavyeyle gezmek için Ctrl K daha hızlıdır. */
export function AracMenusu({ araclar, kapat }: { araclar: Arac[]; kapat: () => void }) {
  const { arac } = useBaglam();
  const kutu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    kutu.current?.querySelector('button')?.focus();
  }, []);
  return (
    <div className="arac-menusu-alani" onPointerDown={(e) => e.target === e.currentTarget && kapat()}>
      <div ref={kutu} className="arac-menusu" role="menu" aria-label="Araçlar" onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), kapat())}>
        {GRUPLAR.map((g) => {
          const l = araclar.filter((a) => a.grup === g);
          return (
            l.length > 0 && (
              <section key={g}>
                <h2>{g}</h2>
                {l.map((a) => (
                  <button key={a.id} role="menuitem" title={a.ne} onClick={() => (kapat(), arac(a.id))}>
                    {a.ad}
                    {a.tus && <kbd>{a.tus}</kbd>}
                  </button>
                ))}
              </section>
            )
          );
        })}
      </div>
    </div>
  );
}
