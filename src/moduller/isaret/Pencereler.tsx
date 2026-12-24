import { useRef, useState } from 'react';
import { useAnnotation, type AnnotationBundle } from '@embedpdf/react/annotation';
import { useKernel, usePageList, type Engine } from '@embedpdf/react/runtime';
import { useSearch, type SearchHit } from '@embedpdf/react/search';
import { useBaglam } from '../../modul';
import { Alan, Pencere } from '../../ortak/Pencere';
import { hatirla, RENKLER } from './ayar';

type Dortgen = SearchHit['segments'][number]['quad'];

/** Kapsayan kutu; motor vurguyu bu kutunun içine çizer. */
function kutu(dortgenler: Dortgen[]) {
  const n = dortgenler.flatMap((d) => [d.upperLeft, d.upperRight, d.lowerLeft, d.lowerRight]);
  const x = Math.min(...n.map((p) => p.x));
  const y = Math.min(...n.map((p) => p.y));
  return { x, y, width: Math.max(...n.map((p) => p.x)) - x, height: Math.max(...n.map((p) => p.y)) - y };
}

/** Bulunan yerleri motorun kendi dışa aktarma biçiminde vurgulara çevirir. */
function vurguPaketi(yerler: readonly SearchHit[], sayfalar: ReturnType<typeof usePageList>, renk: string, opacity: number): AnnotationBundle {
  const an = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  // Paket, bir vurgunun motordan dışa aktarılmış hâlinin bütün alanlarını ister.
  const bos = { appearanceState: null, structurePosition: null, contents: null, subject: null, author: null, reply: null, popup: null, groupId: null, userId: null, createdBy: null, modifiedBy: null, importedBy: null, actions: null, richText: null };
  const bayrak = { invisible: false, hidden: false, print: true, noZoom: false, noRotate: false, noView: false, readOnly: false, locked: false, toggleNoView: false, lockedContents: false };
  const ortak = { ...bos, ...bayrak, hasAppearance: true, subtype: 'highlight', color: renk, opacity, blendMode: 'multiply', createdAt: an, modifiedAt: an };
  return {
    format: 'embedpdf/annotations',
    version: 1,
    pages: [...new Set(yerler.map((h) => h.pageIndex))].map((i) => ({ page: sayfalar[i].ref, position: i, size: sayfalar[i].size })),
    items: yerler.map((h, i) => {
      const quadPoints = h.segments.map((s) => s.quad);
      // `ref` yalnız paket içinde ayırt eder; motor belgede yeni numara verir.
      return { resources: {}, data: { ...ortak, nm: crypto.randomUUID(), ref: { kind: 'objectNumber', page: h.page, objectNumber: 1_000_000 + i }, page: h.page, quadPoints, rect: kutu(quadPoints) } };
    }),
    resources: {},
  } as unknown as AnnotationBundle;
}

export function HepsiniVurgula({ kapat }: { kapat: () => void }) {
  const isaret = useAnnotation();
  const ara = useSearch();
  const sayfalar = usePageList();
  const b = useBaglam();
  const [sozcuk, setSozcuk] = useState('');
  const [renk, setRenk] = useState(RENKLER.highlight[0].renk);
  const kutu = useRef<HTMLInputElement>(null);

  const yap = async () => {
    const text = sozcuk.trim();
    const bulunan = await ara.findAll({ text });
    const yerler = bulunan.filter((h) => h.segments.length);
    if (!yerler.length) {
      // Pencere açık kalır; düğme bu sırada kapalı olduğu için odağı kutuya geri ver.
      setTimeout(() => kutu.current?.focus());
      throw `"${text}" bu belgede bulunamadı.`;
    }
    // Tek tek `create` her işarette tüm listeyi yeniden kurar (820 yerde yarım dakikayı geçen donma); içe aktarma tek seferde ve tek geri alma adımıdır.
    await isaret.import(vurguPaketi(yerler, sayfalar, renk, isaret.tools.getDefaults('highlight').opacity ?? 0.45));
    hatirla('highlight', { color: renk });
    b.bildir(`"${text}" ${yerler.length} yerde vurgulandı.`);
  };

  return (
    <Pencere baslik="Her yerde vurgula" ne="Sözcüğün geçtiği her yer vurgulanır. Tek geri alma hepsini kaldırır." dugme="Hepsini vurgula" kapat={kapat} yap={yap} pasif={!sozcuk.trim()}>
      <Alan ad="Sözcük">
        <input ref={kutu} autoFocus value={sozcuk} onChange={(e) => setSozcuk(e.target.value)} />
      </Alan>
      <div className="alan" role="radiogroup" aria-label="Renk">
        <span>Renk</span>
        <div className="renk-sec">
          {RENKLER.highlight.map((r) => (
            <button key={r.renk} type="button" role="radio" aria-checked={renk === r.renk} aria-label={r.ad} title={r.ad} style={{ '--r': r.renk } as React.CSSProperties} onClick={() => setRenk(r.renk)} />
          ))}
        </div>
      </div>
    </Pencere>
  );
}

const GOMULMEZ = ['widget', 'link', 'popup'];

/** Ayrı bir kopyada işaretleri sayfa çizimine katar; form alanları ve bağlantılar olduğu gibi kalır. */
async function gom(motor: Engine, veri: Uint8Array, sifre?: string) {
  const belge = await motor.open({ kind: 'bytes', bytes: veri.slice() }, sifre ? { password: sifre } : undefined);
  try {
    const { annotations } = await belge.annotations.list();
    const sayfalar = new Map<number, typeof annotations>();
    for (const a of annotations.filter((x) => !GOMULMEZ.includes(x.subtype))) {
      const n = a.page.objectNumber;
      sayfalar.set(n, [...(sayfalar.get(n) ?? []), a]);
    }
    if (!sayfalar.size) throw 'Bu belgede sayfaya gömülecek işaret yok.';
    for (const liste of sayfalar.values()) {
      await belge.page(liste[0].page).annotations.flatten(liste.map((a) => a.ref));
      await new Promise((r) => setTimeout(r));
    }
    return await belge.download();
  } finally {
    await belge.close();
  }
}

export function Gom({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  // motor.ts modülleri yüklediği için oradan içe aktarılamaz; aynı motor çekirdekten alınır.
  const { engine } = useKernel();
  return (
    <Pencere
      baslik="İşaretleri sayfaya göm"
      ne="İşaretler sayfanın parçası olur, artık düzenlenemez. Not simgeleri görünür, not yazıları taşınmaz. Sonuç yeni belge olarak açılır."
      dugme="Göm"
      kapat={kapat}
      yap={async () => b.yeniBelge(`${b.ad} (gömülü)`, await gom(engine, await b.veri(), b.dosya.sifre), b.dosya.sifre)}
    />
  );
}
