import { useState } from 'react';
import { charRangeForTextOffsets } from '@embedpdf/engine-core';
import type { Rect } from '@embedpdf/core-geometry';
import { useRedaction } from '@embedpdf/react/redaction';
import { useBaglam } from '../../modul';
import { Alan, Pencere } from '../../ortak/Pencere';
import { karakterler, motorda, nefes, sayfaListesi } from './belge';
import { bul, TURLER, type Tur } from './desen';

type Bulgu = { sayfa: number; tur: string; metin: string; kutular: Rect[] };

/** Aynı satırdaki karakter kutularını birleştirir. */
function satirlar(k: Rect[]): Rect[] {
  const l: Rect[] = [];
  for (const b of k) {
    const s = l.at(-1);
    const orta = b.y + b.height / 2;
    if (s && orta > s.y && orta < s.y + s.height && b.x - (s.x + s.width) < b.height * 1.5 && b.x >= s.x - 1) {
      const y = Math.min(s.y, b.y);
      s.height = Math.max(s.y + s.height, b.y + b.height) - y;
      s.width = Math.max(s.x + s.width, b.x + b.width) - s.x;
      s.y = y;
    } else l.push({ ...b });
  }
  return l;
}

async function ara(veri: Uint8Array, sifre: string | undefined, turler: Tur[], sozcuk: string, ilerleme: (s: string) => void) {
  return motorda(veri, sifre, async (d) => {
    const liste = await sayfaListesi(d);
    const bulgular: Bulgu[] = [];
    for (const [sira, p] of liste.entries()) {
      if (sira % 10 === 9) {
        ilerleme(`${sira + 1} / ${liste.length} sayfaya bakıldı`);
        await nefes();
      }
      const s = d.page(p.ref);
      const anlik = await s.text.get();
      const e = bul(anlik.text, turler, sozcuk);
      if (!e.length) continue;
      const k = await karakterler(s);
      for (const x of e) {
        const a = charRangeForTextOffsets(anlik, { start: x.bas, count: x.son - x.bas });
        const kutular = satirlar(k.filter((c) => c.i >= a.start && c.i < a.start + a.count).map((c) => c.kutu));
        if (kutular.length) bulgular.push({ sayfa: sira, tur: x.tur, metin: x.metin, kutular });
      }
    }
    return bulgular;
  });
}

export function KisiselBul({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const karartma = useRedaction();
  const [turler, setTurler] = useState<Tur[]>(Object.keys(TURLER) as Tur[]);
  const [sozcuk, setSozcuk] = useState('');
  const [bulgular, setBulgular] = useState<Bulgu[] | null>(null);
  const [cikan, setCikan] = useState<Set<number>>(new Set());
  const [durum, setDurum] = useState<string | null>(null);
  const [suruyor, setSuruyor] = useState(false);
  const secili = bulgular?.filter((_, i) => !cikan.has(i)) ?? [];

  const baslat = async () => {
    setSuruyor(true);
    setBulgular(null);
    setCikan(new Set());
    setDurum('Aranıyor…');
    try {
      setBulgular(await ara(await b.veri(), b.dosya.sifre, turler, sozcuk, setDurum));
      setDurum(null);
    } catch (h) {
      console.warn(h);
      setDurum('Belgenin yazısı okunamadı.');
    }
    setSuruyor(false);
  };

  const isaretle = async () => {
    if (!karartma.canMark()) throw 'Bu belge işaretlemeye kapalı.';
    for (const [i, x] of secili.entries()) {
      for (const k of x.kutular) await karartma.markArea(x.sayfa, k);
      if (i % 50 === 49) {
        setDurum(`${i + 1} / ${secili.length} bulgu işaretlendi`);
        await nefes();
      }
    }
    b.bildir(`${secili.length} bulgu karartma için işaretlendi. Silmek için Uygula de.`);
  };

  return (
    <Pencere
      baslik="Kişisel bilgiyi bul"
      ne="Arama bu bilgisayarda yapılır. Gözden kaçan olabilir (resimdeki yazı, alışılmadık yazım); belgeyi bir de kendin tara."
      kapat={kapat}
      dugme={`${secili.length} bulguyu işaretle`}
      yap={isaretle}
      pasif={!secili.length}
    >
      <div className="koruma-turler">
        {(Object.keys(TURLER) as Tur[]).map((t) => (
          <label key={t}>
            <input type="checkbox" checked={turler.includes(t)} onChange={() => setTurler((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]))} />
            {TURLER[t].ad}
          </label>
        ))}
      </div>
      <Alan ad="Ayrıca şu sözcüğü ara">
        <input
          type="text"
          value={sozcuk}
          onChange={(e) => setSozcuk(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void baslat();
            }
          }}
        />
      </Alan>
      <button type="button" className="komut koruma-ara" disabled={suruyor || (!turler.length && !sozcuk.trim())} onClick={baslat}>
        Belgede ara
      </button>
      {durum && <p role="status">{durum}</p>}
      {bulgular && (
        <>
          <p role="status">{bulgular.length ? `${bulgular.length} bulgu` : 'Bir şey bulunamadı.'}</p>
          {bulgular.length > 0 && (
            <ul className="koruma-bulgular">
              {/* Binlerce satır arayüzü dondurur. */}
              {bulgular.slice(0, 300).map((x, i) => (
                <li key={i}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!cikan.has(i)}
                      onChange={() =>
                        setCikan((s) => {
                          const y = new Set(s);
                          if (!y.delete(i)) y.add(i);
                          return y;
                        })
                      }
                    />
                    <span>{x.metin}</span>
                    <small>
                      {x.tur}, s. {x.sayfa + 1}
                    </small>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {bulgular.length > 300 && <p>İlk 300 bulgu listelendi; kalan {bulgular.length - 300} tanesi de seçili.</p>}
        </>
      )}
    </Pencere>
  );
}
