import { useEffect, useMemo, useRef, useState } from 'react';

export type Komut = { ad: string; tus?: string; es?: string; yap: () => void };

const sade = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i');

/** Ctrl K: ekranda yer kaplamayan her şey burada. Sayı yazınca sayfaya gider, başka metni belgede arar. */
export function Komutlar({ komutlar, toplam, git, ara, kapat }: { komutlar: Komut[]; toplam: number; git: (n: number) => void; ara: (m: string) => void; kapat: () => void }) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const liste = useRef<HTMLUListElement>(null);
  const bulunan = useMemo(() => {
    const m = q.trim();
    const n = /^\d+$/.test(m) ? +m : 0;
    const l = komutlar.filter((k) => sade(`${k.ad} ${k.es ?? ''}`).includes(sade(m)));
    if (n >= 1 && n <= toplam) l.unshift({ ad: `${n}. sayfaya git`, yap: () => git(n) });
    if (m) l.push({ ad: `Belgede ara: ${m}`, tus: 'Ctrl F', yap: () => ara(m) });
    return l;
  }, [q, komutlar, toplam, git, ara]);
  useEffect(() => setI(0), [q]);
  useEffect(() => {
    liste.current?.children[i]?.scrollIntoView({ block: 'nearest' });
  }, [i]);
  const calistir = (k?: Komut) => k && (kapat(), k.yap());

  return (
    <div className="perde ustten" onPointerDown={(e) => e.target === e.currentTarget && kapat()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Komutlar"
        className="komutlar"
        onKeyDown={(e) => {
          if (e.key === 'Escape') kapat();
          else if (e.key === 'ArrowDown') e.preventDefault(), setI((x) => Math.min(x + 1, bulunan.length - 1));
          else if (e.key === 'ArrowUp') e.preventDefault(), setI((x) => Math.max(x - 1, 0));
          else if (e.key === 'Enter') e.preventDefault(), calistir(bulunan[i]);
          else return;
          e.stopPropagation();
        }}
      >
        <input autoFocus placeholder="Komut, sayfa numarası ya da aranacak söz" aria-label="Komut ara" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul ref={liste} role="listbox">
          {bulunan.map((k, n) => (
            <li key={k.ad} role="option" aria-selected={n === i} onPointerMove={() => setI(n)} onClick={() => calistir(k)}>
              {k.ad}
              {k.tus && <kbd>{k.tus}</kbd>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
