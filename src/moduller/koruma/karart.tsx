import { useCallback, useEffect, useState } from 'react';
import { useAnnotation, useAnnotationEvent } from '@embedpdf/react/annotation';
import { useInteraction, useInteractionState } from '@embedpdf/react/interaction';
import { usePendingRedactions, useRedaction, useRedactionEvent } from '@embedpdf/react/redaction';
import { usePage } from '@embedpdf/react/runtime';
import { useBaglam } from '../../modul';
import { Pencere } from '../../ortak/Pencere';
import { dortgenKutusu, kisitDenetle, KISITLI } from './belge';
import { hazirla, uygula, type Hazir } from './uygula';

/** R: seçili metin varsa işaretler, yoksa karartma aracını açar kapatır. */
export function useKarart() {
  const karartma = useRedaction();
  const etkilesim = useInteraction();
  const isaret = useAnnotation();
  const { activeToolId } = useInteractionState();
  const b = useBaglam();
  return () => {
    if (!karartma.canMark()) return b.bildir(KISITLI);
    isaret.tools.updateDefaults('redact', { color: '#d8452b' });
    const degistir = () => etkilesim.activateTool(activeToolId === 'redact' ? 'pointer' : 'redact');
    void karartma.markSelection().then((s) => s.marks.length || degistir(), degistir);
  };
}

/** İşaretli yerler taralı görünsün; motorun tek ince çizgisi gözden kaçabiliyor. */
export function Taramalar() {
  const { pageIndex, transform } = usePage();
  const isaretler = usePendingRedactions({ page: pageIndex });
  const notlar = useAnnotation();
  // Sayfa uzayı × ölçek; döndürmeyi üstteki sarmalayıcı uygular.
  const k = transform.viewScale;
  return isaretler.flatMap((m) => {
    // Çok satırlı metin işaretinde toplam kutu değil satırlar: silinecek olan yalnız onlar.
    const q = (notlar.get(m.ref) as { quadPoints?: object[] } | null)?.quadPoints;
    return (q?.length ? q.map(dortgenKutusu) : [m.bounds]).map(({ x, y, width, height }, i) => (
      <i key={`${JSON.stringify(m.ref)}${i}`} className="karart-tarama" style={{ left: x * k, top: y * k, width: width * k, height: height * k }} />
    ));
  });
}

/**
 * Belgedeki karartma işaretlerinin sayısı. `useRedactionState` bunu her kaydırma adımında bütün sayfaları gezerek sayar ve 820 sayfada
 * arayüzü dondurur; burada yalnız işaretler değişince ve belge yeniden okununca sayılır.
 */
function useIsaretSayisi() {
  const karartma = useRedaction();
  const [adet, setAdet] = useState(0);
  const say = useCallback(() => setAdet(karartma.getPendingCount()), [karartma]);
  useEffect(say, [say]);
  useRedactionEvent((k) => k.onPendingChanged, say);
  useAnnotationEvent((i) => i.onResynced, say);
  return adet;
}

export function Serit() {
  const karartma = useRedaction();
  const etkilesim = useInteraction();
  const { activeToolId } = useInteractionState();
  const adet = useIsaretSayisi();
  const [onay, setOnay] = useState(false);
  if (!adet && activeToolId !== 'redact') return null;
  return (
    <>
      <div className="karart-serit" role="toolbar" aria-label="Karartma">
        <strong>{adet ? `${adet} yer işaretli` : 'Metni seç ya da kutu çiz'}</strong>
        <button className="dolu" disabled={!adet} onClick={() => setOnay(true)}>
          Uygula
        </button>
        <button
          className="yazi"
          onClick={() => {
            etkilesim.activateTool('pointer');
            void karartma.clearPending();
          }}
        >
          Vazgeç
        </button>
      </div>
      {onay && <Onay kapat={() => setOnay(false)} />}
    </>
  );
}

function Onay({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const karartma = useRedaction();
  const etkilesim = useInteraction();
  const [hazir, setHazir] = useState<Hazir | null>(null);
  const [engel, setEngel] = useState<string | null>(null);
  const [okunan, setOkunan] = useState('');
  const [resim, setResim] = useState(false);
  useEffect(() => {
    void (async () => {
      try {
        setHazir(await hazirla(await kisitDenetle(b), b.dosya.sifre, setOkunan));
      } catch (h) {
        console.warn(h);
        setEngel(typeof h === 'string' ? h : 'İşaretler okunamadı.');
      }
    })();
  }, []);
  const yap = async () => {
    const s = await uygula(hazir!, b.dosya.sifre, resim);
    etkilesim.activateTool('pointer');
    await karartma.clearPending();
    b.yeniBelge(`${b.ad}-karartilmis`, s.veri, b.dosya.sifre);
    b.bildir(
      s.resimSayfalari.length
        ? `Karartıldı. Temizliği metin olarak kanıtlanamadığı için ${s.resimSayfalari.join(', ')}. sayfa resme çevrildi.`
        : 'Karartıldı ve denetlendi. Yeni belgeyi kaydet.',
    );
  };
  return (
    <Pencere baslik="Karartmayı uygula" ne="Altındaki metin kalıcı olarak silinir." kapat={kapat} dugme="Kalıcı olarak karart" yap={yap} pasif={!hazir?.adet}>
      <p>Sonuç yeni belge olarak açılır, özgün dosya olduğu gibi kalır. Belge bilgisi, ekli dosyalar ve gizli üst veriler de silinir.</p>
      {hazir && (
        <p>
          {hazir.adet} yer, {hazir.sayfalar.length} sayfada.
        </p>
      )}
      {hazir && hazir.baskaYerde.length > 0 && (
        <p className="hata" role="alert">
          Dikkat: kararttığın sözcüklerden bazıları işaretlemediğin yerlerde de geçiyor (sayfa {hazir.baskaYerde.slice(0, 12).join(', ')}
          {hazir.baskaYerde.length > 12 ? ' ve diğerleri' : ''}). Oradakiler silinmez.
        </p>
      )}
      <label className="karart-onay">
        <input type="checkbox" checked={resim} onChange={(e) => setResim(e.target.checked)} />
        İşaretli sayfaları resme çevir (en güvenlisi, o sayfalarda yazı seçilemez)
      </label>
      {engel && (
        <p className="hata" role="alert">
          {engel}
        </p>
      )}
      {!hazir && !engel && <p role="status">İşaretler okunuyor… {okunan}</p>}
    </Pencere>
  );
}
