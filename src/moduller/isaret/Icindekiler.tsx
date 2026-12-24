import { useState } from 'react';
import { useOutline, useOutlineState, type OutlineItem } from '@embedpdf/react/outline';
import { useSelection } from '@embedpdf/react/selection';
import { useBaglam } from '../../modul';
import { Pencere } from '../../ortak/Pencere';
import { Im } from './Simge';

type Oge = OutlineItem;

/** Seçili metnin ilk satırı, yoksa sayfa numarası. */
export function useYerImiEkle() {
  const icindekiler = useOutline();
  const secim = useSelection();
  const b = useBaglam();
  return async () => {
    const metin = secim.hasSelection() ? await secim.readText().catch(() => '') : '';
    const title = metin.trim().split(/\r?\n/)[0].slice(0, 80) || `Sayfa ${b.sayfa}`;
    await icindekiler.ensureLoaded();
    if (!icindekiler.canEdit()) throw 'Bu belgenin içindekiler listesi değiştirilemiyor.';
    await icindekiler.create({ title });
    b.bildir(`Yer imi eklendi: ${title}`);
  };
}

export function Icindekiler() {
  const icindekiler = useOutline();
  const { rows, current, status } = useOutlineState();
  const b = useBaglam();
  const ekle = useYerImiEkle();
  const [adlanan, setAdlanan] = useState<number | null>(null);
  const [silinecek, setSilinecek] = useState<Oge | null>(null);
  const hata = () => b.bildir('İçindekiler değiştirilemedi.');
  const sil = (o: Oge) => void icindekiler.delete([o.ref]).catch(hata);
  const adVer = (o: Oge, yazi: string) => {
    setAdlanan(null);
    const title = yazi.trim();
    if (title && title !== o.title) void icindekiler.update(o.ref, { title }).catch(hata);
  };

  return (
    <>
      <h2>İçindekiler</h2>
      <button className="yerimi-ekle" title="Bu sayfaya yer imi ekle (B)" onClick={() => void ekle().catch((h) => (typeof h === 'string' ? b.bildir(h) : hata()))}>
        <Im ad="yerimi" boy={17} />
        Bu sayfaya yer imi ekle
      </button>
      {status === 'ready' && rows.length === 0 && <p>Bu belgede içindekiler listesi yok.</p>}
      {rows.map(({ item, depth, hasChildren, expanded }) => {
        const no = item.ref.objectNumber;
        return (
          <div key={no} className="satir" style={{ paddingLeft: depth * 14 }} aria-current={no === current?.objectNumber}>
            {hasChildren ? (
              <button className={expanded ? 'ok acik' : 'ok'} onClick={() => icindekiler.toggle(item.ref)} aria-label={expanded ? 'Kapat' : 'Aç'}>
                <Im ad="asagi" boy={14} />
              </button>
            ) : (
              <i />
            )}
            {adlanan === no ? (
              <input
                autoFocus
                aria-label="Yer imi adı"
                defaultValue={item.title}
                onFocus={(e) => e.target.select()}
                onBlur={(e) => adVer(item, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') (e.currentTarget.value = item.title), e.currentTarget.blur();
                }}
              />
            ) : (
              <>
                <button className="baslik" onClick={() => icindekiler.activate(item.ref)} onKeyDown={(e) => e.key === 'F2' && setAdlanan(no)}>
                  {item.title}
                </button>
                <button className="satir-is" aria-label={`Yeniden adlandır: ${item.title}`} title="Yeniden adlandır" onClick={() => setAdlanan(no)}>
                  <Im ad="duzenle" boy={15} />
                </button>
                <button className="satir-is" aria-label={`Sil: ${item.title}`} title="Sil" onClick={() => (hasChildren ? setSilinecek(item) : sil(item))}>
                  <Im ad="sil" boy={15} />
                </button>
              </>
            )}
          </div>
        );
      })}
      {silinecek && (
        <Pencere baslik="Başlık silinsin mi?" ne={`"${silinecek.title}" altındaki başlıklarla birlikte silinir. Geri alabilirsin.`} dugme="Hepsini sil" yap={() => sil(silinecek)} kapat={() => setSilinecek(null)} />
      )}
    </>
  );
}
