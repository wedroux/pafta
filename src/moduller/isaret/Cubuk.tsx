import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useInteractionState } from '@embedpdf/react/interaction';
import { SEKIL, TEMEL, useAracSec } from './araclar';
import { Im } from './Simge';

const SON = 'pafta-isaret-sekil';

/** Taşınabilir çubuğun içindeki düğmeler. */
export function CubukDugmeleri() {
  const sec = useAracSec();
  const { activeToolId } = useInteractionState();
  const [son, setSon] = useState(() => SEKIL.find((a) => a.id === localStorage.getItem(SON)) ?? SEKIL.find((a) => a.id === 'square')!);
  const [acik, setAcik] = useState(false);
  const dugme = useRef<HTMLButtonElement>(null);
  const etkin = SEKIL.find((a) => a.id === activeToolId);
  // Menüden ya da kısayoldan seçilen de düğmede kalır.
  useEffect(() => {
    if (!etkin) return;
    setSon(etkin);
    localStorage.setItem(SON, etkin.id);
  }, [etkin]);
  return (
    <>
      {TEMEL.map((a) => (
        <button key={a.id} aria-pressed={activeToolId === a.id} onClick={() => sec(a.id)} title={`${a.ad} (${a.tus})`}>
          <Im ad={a.simge} />
          <span>{a.ad}</span>
        </button>
      ))}
      <button ref={dugme} aria-label="Şekil" aria-haspopup="menu" aria-expanded={acik} aria-pressed={!!etkin} onClick={() => setAcik(!acik)} title={`Şekil: ${son.ad}`}>
        <Im ad={son.simge} />
        <span>Şekil</span>
      </button>
      {acik && <SekilBalonu dugme={dugme.current!} secili={activeToolId} sec={sec} kapat={() => setAcik(false)} />}
    </>
  );
}

/** Çubuk hangi kenardaysa balon öbür yana açılır ve pencerenin içinde kalır. */
function SekilBalonu({ dugme, secili, sec, kapat }: { dugme: HTMLElement; secili: string | null; sec: (id: string) => void; kapat: () => void }) {
  const kutu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const yerlestir = () => {
      const k = kutu.current!;
      const d = dugme.getBoundingClientRect();
      const cubuk = dugme.closest('nav')!;
      const c = cubuk.getBoundingClientRect();
      const { width: en, height: boy } = k.getBoundingClientRect();
      const kenar = cubuk.dataset.kenar;
      const x = kenar === 'sol' ? c.right + 6 : kenar === 'sag' ? c.left - en - 6 : d.x + d.width / 2 - en / 2;
      const y = kenar === 'alt' ? c.top - boy - 6 : kenar === 'ust' ? c.bottom + 6 : d.y + d.height / 2 - boy / 2;
      k.style.left = `${Math.max(8, Math.min(innerWidth - en - 8, x))}px`;
      k.style.top = `${Math.max(8, Math.min(innerHeight - boy - 8, y))}px`;
      k.style.visibility = 'visible';
    };
    yerlestir();
    (kutu.current!.querySelector<HTMLElement>('[aria-checked=true]') ?? (kutu.current!.firstElementChild as HTMLElement)).focus();
    addEventListener('resize', yerlestir);
    return () => removeEventListener('resize', yerlestir);
  }, [dugme]);
  useEffect(() => {
    const disari = (e: PointerEvent) => !kutu.current!.contains(e.target as Node) && !dugme.contains(e.target as Node) && kapat();
    addEventListener('pointerdown', disari, true);
    return () => removeEventListener('pointerdown', disari, true);
  }, [dugme, kapat]);
  return createPortal(
    <div
      ref={kutu}
      className="sekil-balonu"
      role="menu"
      aria-label="Şekil"
      onKeyDown={(e) => {
        // Sayfa çevirme ve harf kısayolları balon açıkken çalışmasın.
        if (!e.ctrlKey) e.stopPropagation();
        const ogeler = [...kutu.current!.children] as HTMLElement[];
        const i = ogeler.indexOf(document.activeElement as HTMLElement);
        const adim = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (adim) e.preventDefault(), ogeler[(i + adim + ogeler.length) % ogeler.length].focus();
        if (e.key === 'Escape' || e.key === 'Tab') e.preventDefault(), kapat(), dugme.focus();
      }}
    >
      {SEKIL.map((a) => (
        <button
          key={a.id}
          role="menuitemradio"
          aria-checked={secili === a.id}
          onClick={() => {
            sec(a.id);
            kapat();
            dugme.blur();
          }}
        >
          <Im ad={a.simge} boy={18} />
          <span>{a.ad}</span>
          <kbd>{a.tus}</kbd>
        </button>
      ))}
    </div>,
    document.body,
  );
}
