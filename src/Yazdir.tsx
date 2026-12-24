import { useState } from 'react';
import { useDocuments, usePageList } from '@embedpdf/react/runtime';
import { useBaglam } from './modul';
import { sayfaAraligi } from './ortak/aralik';
import { Alan, Pencere, Secenek } from './ortak/Pencere';

export function Yazdir({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const belgeler = useDocuments();
  const sayfalar = usePageList();
  const [aralik, setAralik] = useState('');
  const [isaretli, setIsaretli] = useState(1);
  const [durum, setDurum] = useState('');
  return (
    <Pencere
      baslik="Yazdır"
      kapat={kapat}
      dugme="Yazdır"
      yap={async () => {
        const no = sayfaAraligi(aralik, b.toplam);
        const is = await belgeler.preparePrint(b.belgeId, {
          pages: no.map((n) => sayfalar[n - 1].ref),
          includeAnnotations: !!isaretli,
          onProgress: (p) => setDurum(`${p.pagesRendered} / ${p.pageCount} sayfa hazır`),
        });
        await is.print();
        // Yazdırma odağı gizli çerçeveye alır; geri verilmezse kısayollar çalışmaz.
        setTimeout(() => {
          (document.activeElement as HTMLElement | null)?.blur();
          window.focus();
          is.destroy();
        }, 1000);
      }}
    >
      <Alan ad="Sayfalar">
        <input autoFocus value={aralik} onChange={(e) => setAralik(e.target.value)} placeholder={`Hepsi (1-${b.toplam})`} />
      </Alan>
      <Secenek ad="İşaretlerin" deger={isaretli} sec={setIsaretli} secenekler={[[1, 'Görünsün'], [0, 'Görünmesin']]} />
      {durum && <p>{durum}</p>}
    </Pencere>
  );
}
