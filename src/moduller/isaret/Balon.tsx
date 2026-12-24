import { useEffect, useRef, useState } from 'react';
import { SelectionMenu } from '@embedpdf/react/selection';
import { AnnotationMenu, useAnnotation, useAnnotationState, type Annotation, type AnnotationPatch } from '@embedpdf/react/annotation';
import { useCapability } from '@embedpdf/react/runtime';
import { useBaglam } from '../../modul';
import { METIN, SEKIL, TEMEL, useAracSec } from './araclar';
import { aracTuru, BOY, hatirla, KALINLIK, RENKLER, yama, type Ayar } from './ayar';
import { Yardim } from './motor';
import { Im } from './Simge';

const VURGU = ['highlight', 'note'];
const KALIN = ['ink', 'line', 'arrow', 'square', 'circle', 'distance', 'perimeter', 'area'];
const RENKLI = [...METIN, ...KALIN, 'note', 'free-text'];
const DOLGULU = ['square', 'circle'];

export function Ustluk() {
  const sec = useAracSec();
  const { arac } = useBaglam();
  return (
    <>
      <SelectionMenu>
        <div className="balon metin-balonu">
          {[...TEMEL, ...SEKIL]
            .filter((a) => METIN.includes(a.id))
            .map((a) => (
              <button key={a.id} onClick={() => sec(a.id)}>
                <Im ad={a.simge} boy={18} />
                {a.id === 'squiggly' ? 'Dalgalı' : a.ad}
              </button>
            ))}
          <button onClick={() => arac('cevir')}>
            <Im ad="cevir" boy={18} />
            Çevir
          </button>
        </div>
      </SelectionMenu>
      <AnnotationMenu>
        <IsaretBalonu />
      </AnnotationMenu>
    </>
  );
}

type Kutu = { x: number; y: number; width: number; height: number };

/** Motor metin kutusunu büyütmez: yazarken taşan kutu, yazma bitince yazıyı alacak kadar uzatılır. */
export function KutuSigdir() {
  const isaret = useAnnotation();
  const { editing } = useAnnotationState();
  const anahtar = editing ? JSON.stringify(editing.ref) : '';
  useEffect(() => {
    if (!editing) return;
    let oran = 1;
    const olc = (e: Event) => {
      const el = e.target as HTMLElement;
      if (el.isContentEditable && el.closest('.sahne')) oran = el.scrollHeight / el.clientHeight;
    };
    document.addEventListener('input', olc, true);
    return () => {
      document.removeEventListener('input', olc, true);
      const a = isaret.get(editing.ref) as (Annotation & { rect: Kutu }) | null;
      if (a && oran > 1.02) void isaret.update(a.ref, { rect: { ...a.rect, height: a.rect.height * oran } } as AnnotationPatch).catch(() => {});
    };
  }, [anahtar, isaret]);
  return null;
}

function IsaretBalonu() {
  const isaret = useAnnotation();
  const yardim = useCapability(Yardim);
  const { selected } = useAnnotationState();
  const tek = selected.length === 1 ? (selected[0] as Annotation & Record<string, unknown>) : null;
  const tur = tek ? aracTuru(tek as never) : '';
  const renkler = VURGU.includes(tur) ? RENKLER.highlight : RENKLER.cizgi;
  const renk = (tek?.[tur === 'free-text' ? 'fontColor' : 'color'] as string | undefined)?.toLowerCase();
  const dolu = !!tek?.interiorColor;

  const ayarla = (ek: Ayar) => {
    // Dolgu rengi çizgi rengini izler.
    const a: Ayar = DOLGULU.includes(tur) ? { dolu, color: renk, ...ek } : ek;
    const y = yama(tur, a);
    // Yazı büyürken kutu da aynı oranda büyür; satırlar aynı yerden kırılır, yazı kesilmez.
    const kutu = tek!.rect as Kutu;
    const oran = ek.fontSize ? ek.fontSize / (tek!.fontSize as number) : 1;
    if (oran !== 1) y.rect = { ...kutu, width: kutu.width * oran, height: kutu.height * oran };
    void isaret.update(tek!.ref, y as AnnotationPatch).catch(() => {});
    hatirla(tur, ek);
    isaret.tools.updateDefaults(tur, yama(tur, ek, ek.color ?? renk));
  };

  return (
    <div className="balon isaret-balonu" onPointerDown={(e) => e.stopPropagation()}>
      {tur === 'note' && <NotKutusu key={JSON.stringify(tek!.ref)} ilk={(tek!.contents as string) ?? ''} yaz={(contents) => isaret.update(tek!.ref, { contents })} />}
      {tek && RENKLI.includes(tur) && (
        <span role="radiogroup" aria-label="Renk">
          {renkler.map((r) => (
            <button key={r.renk} className="renk" role="radio" aria-checked={r.renk === renk} style={{ '--r': r.renk } as React.CSSProperties} aria-label={r.ad} title={r.ad} onClick={() => ayarla({ color: r.renk })} />
          ))}
        </span>
      )}
      {tek && KALIN.includes(tur) && (
        <span role="radiogroup" aria-label="Kalınlık">
          {KALINLIK.map(([k, ad]) => (
            <button key={k} className="kalinlik" role="radio" aria-checked={tek.strokeWidth === k} aria-label={ad} title={ad} onClick={() => ayarla({ strokeWidth: k })}>
              <i style={{ height: k + (k === 1 ? 0 : 1) }} />
            </button>
          ))}
        </span>
      )}
      {tur === 'free-text' && (
        <span role="radiogroup" aria-label="Yazı boyu">
          {BOY.map(([k, ad, kisa]) => (
            <button key={k} className="boy" role="radio" aria-checked={tek!.fontSize === k} aria-label={`${ad} yazı`} title={`${ad} yazı`} onClick={() => ayarla({ fontSize: k })}>
              <b style={{ fontSize: k * 0.6 + 6 }}>{kisa}</b>
            </button>
          ))}
        </span>
      )}
      {DOLGULU.includes(tur) && (
        <button aria-pressed={dolu} onClick={() => ayarla({ dolu: !dolu })}>
          Dolgu
        </button>
      )}
      <button
        aria-label="Sil"
        title="Sil"
        onClick={() => yardim.grupla('pafta.sil', () => selected.forEach((s) => void isaret.delete(s.ref).catch(() => {})))}
      >
        <Im ad="sil" boy={18} />
        Sil
      </button>
    </div>
  );
}

function NotKutusu({ ilk, yaz }: { ilk: string; yaz: (m: string) => Promise<unknown> }) {
  const [metin, setMetin] = useState(ilk);
  const son = useRef({ metin: ilk, kayitli: ilk, yaz });
  son.current.metin = metin;
  son.current.yaz = yaz;
  const isle = () => {
    const s = son.current;
    if (s.metin === s.kayitli) return;
    s.kayitli = s.metin;
    void s.yaz(s.metin).catch(() => {});
  };
  // Yazma durunca ve kutu kapanırken belgeye işlenir.
  useEffect(() => {
    const z = setTimeout(isle, 400);
    return () => clearTimeout(z);
  }, [metin]);
  useEffect(() => isle, []);
  return (
    <textarea
      autoFocus
      rows={4}
      placeholder="Notunu yaz"
      aria-label="Not metni"
      value={metin}
      onChange={(e) => setMetin(e.target.value)}
      onBlur={isle}
      onKeyDown={(e) => !(e.ctrlKey && e.key.toLowerCase() === 's') && e.stopPropagation()}
    />
  );
}
