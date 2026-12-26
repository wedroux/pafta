import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { DocumentHandle, PageRef } from '@embedpdf/core';
import { useCapability, usePage, usePageList } from '@embedpdf/react/runtime';
import { useSelection } from '@embedpdf/react/selection';
import { useStage } from '@embedpdf/react/stage';
import { useBaglam, type Arac, type Baglam, type Modul } from '../../modul';
import { sayfayaGecmesin, suruklenir } from '../../ortak/basis';
import { Yardim } from '../isaret/motor';
import { ACIK, acikMi, cevir, duzSayfa, geri, ileri, KAPALI, kenarY, noktada, ortulu, type Duzen, type Konum } from './satirlar';
import { satirlariBul } from './bul';
import { ayni, takilanlar, takilanYaz, type Takilan } from './takilan';
import './stil.css';

type Yon = 0 | 90 | 180 | 270;
type SayfaDurumu = { konum: Konum; duzen?: Promise<Duzen>; hazir?: Duzen; yon?: Yon };
type Durum = {
  sayfalar: Map<number, SayfaDurumu>;
  /** Perde bu sayfadan başlar; öncekiler açıktır. */
  bas: number;
  /** En son dokunulan sayfa. */
  son: number;
  /** Tekrar edilen işaret. */
  su: Takilan | null;
  /** Artınca kenar ekrana getirilir. */
  goster: number;
};

const durumlar = new Map<string, Durum>();
const dinleyen = new Set<() => void>();
let surum = 0;
const duyur = () => (surum++, dinleyen.forEach((f) => f()));
const useDurum = (id: string) => (useSyncExternalStore((f) => (dinleyen.add(f), () => dinleyen.delete(f)), () => surum), durumlar.get(id));

function ac(b: Baglam, bas: number) {
  const d: Durum = { sayfalar: new Map(), bas, son: bas, su: null, goster: 0 };
  durumlar.set(b.belgeId, d);
  // Menüden açılınca odak düğmede kalır; Boşluk menüyü değil perdeyi açsın.
  (document.activeElement as HTMLElement | null)?.blur?.();
  duyur();
  return d;
}
function kapat(id: string) {
  durumlar.delete(id);
  duyur();
}

/** `no`: 1'den başlayan sayfa. */
function sayfasi(d: Durum, no: number) {
  let s = d.sayfalar.get(no);
  if (!s) d.sayfalar.set(no, (s = { konum: no < d.bas ? ACIK : KAPALI }));
  return s;
}

/** Sayfanın satırları, ekranda durduğu yönde. Resmi alınamayan sayfa da tek parça olarak açılıp sürüklenebilir. */
function incele(belge: DocumentHandle, ref: PageRef, s: SayfaDurumu, yon: Yon, boy: number) {
  if (s.duzen && s.yon === yon) return s.duzen;
  if (s.duzen && s.yon !== yon) s.konum = s.konum === ACIK ? ACIK : KAPALI;
  s.yon = yon;
  s.hazir = undefined;
  const is = (async () => {
    try {
      // İşaretler de çizilir: tablette yazılmış çözüm çoğu zaman işarettir. BMP sıkıştırılmaz, en çabuk o gelir.
      const resim = await belge.page(ref).render.image({ viewport: { kind: 'width', width: 1000 }, rotation: yon, format: 'bmp' });
      return await satirlariBul(await resim.blob());
    } catch (h) {
      console.warn(h);
      return duzSayfa(boy);
    }
  })();
  s.duzen = is;
  void is.then((d) => {
    if (s.duzen !== is) return;
    s.hazir = d;
    duyur();
  });
  return is;
}

const kenar = () => document.querySelector<HTMLElement>('.cozum-kenar[data-son]');
const gorunur = (e: HTMLElement | null) => {
  const k = e?.getBoundingClientRect();
  const a = document.querySelector('.sahne')!.getBoundingClientRect();
  return !!k && k.bottom > a.top && k.top < a.bottom;
};

function useIsler() {
  const b = useBaglam();
  const sahne = useStage();
  const { belge } = useCapability(Yardim);
  const sayfalar = usePageList();
  const guncel = useRef({ b, sayfalar });
  guncel.current = { b, sayfalar };
  /** Satırları bulunmuş hâliyle sayfa; ekranda çizilmemişse kendi yönünde incelenir. */
  const hazirla = async (d: Durum, no: number) => {
    const p = guncel.current.sayfalar[no - 1];
    const s = sayfasi(d, no);
    return [s, await (s.duzen ?? incele(belge, p.ref, s, ((p.rotation + sahne.getViewRotation()) % 360) as Yon, 1.414))] as const;
  };
  const git = (d: Durum, no: number) => {
    d.son = no;
    d.goster++;
    if (no !== guncel.current.b.sayfa) sahne.goToPage(no - 1, { behavior: 'instant' });
    duyur();
  };
  /** Ekranda kenarı görünen sayfa sürer; kenar görünmüyorsa bakılan sayfa. */
  const siradaki = (d: Durum) => (gorunur(kenar()) ? d.son : guncel.current.b.sayfa);

  return {
    ileri: async (d: Durum, paragraf: boolean) => {
      for (let no = siradaki(d); no <= guncel.current.b.toplam; no++) {
        const [s, duzen] = await hazirla(d, no);
        if (acikMi(duzen, s.konum)) continue;
        s.konum = ileri(duzen, s.konum, paragraf);
        return git(d, no);
      }
    },
    geri: async (d: Durum) => {
      const no = siradaki(d);
      const [s, duzen] = await hazirla(d, no);
      s.konum = geri(duzen, s.konum);
      git(d, no);
    },
    koy: (d: Durum, no: number, konum: Konum) => {
      sayfasi(d, no).konum = konum;
      d.son = no;
      duyur();
    },
    isaretle: async (d: Durum) => {
      const no = siradaki(d);
      const [s, duzen] = await hazirla(d, no);
      if (acikMi(duzen, s.konum)) throw 'Bu sayfa bütünüyle açık. Perdeyi takıldığın yere kadar kapat, sonra işaretle.';
      const { dosya, belgeId } = guncel.current.b;
      const bu: Takilan = { sayfa: no, b: s.konum.b, y: kenarY(duzen, s.konum) };
      const l = takilanlar(dosya.yol, belgeId);
      takilanYaz(dosya.yol, belgeId, l.some((x) => ayni(x, bu)) ? l.filter((x) => !ayni(x, bu)) : [...l, bu]);
      d.son = no;
      duyur();
    },
    cozdum: (d: Durum) => {
      const { dosya, belgeId } = guncel.current.b;
      takilanYaz(dosya.yol, belgeId, takilanlar(dosya.yol, belgeId).filter((x) => !ayni(x, d.su!)));
      d.su = null;
      duyur();
    },
    /** Sıradaki takılınan yer: perde orada bırakıldığı gibi iner. */
    takilan: async () => {
      const { b } = guncel.current;
      const l = takilanlar(b.dosya.yol, b.belgeId).filter((x) => x.sayfa <= b.toplam);
      if (!l.length) throw 'Bu belgede takıldığın yer yok. Çözüm perdesi açıkken T ile işaretlersin.';
      const d = durumlar.get(b.belgeId) ?? ac(b, 1);
      const { su } = d;
      const sonra = su ? l.find((x) => x.sayfa > su.sayfa || (x.sayfa === su.sayfa && (x.b > su.b || (x.b === su.b && x.y > su.y + 1e-3)))) : null;
      const bu = sonra ?? l[0];
      const [s] = await hazirla(d, bu.sayfa);
      s.konum = { b: bu.b, y: bu.y };
      d.su = bu;
      git(d, bu.sayfa);
    },
  };
}

const useAraclar = (): Arac[] => {
  const { takilan } = useIsler();
  return [
    {
      id: 'perde',
      ad: 'Çözüm perdesi',
      ne: 'Sayfayı örter, Boşluk ile satır satır açarsın. Dosya değişmez.',
      es: 'çalış cevap gizle kapat ört soru sınav satır',
      tus: 'P',
      grup: 'Çalış',
      yap: (b) => (durumlar.has(b.belgeId) ? kapat(b.belgeId) : void ac(b, b.sayfa)),
    },
    { id: 'takilanlar', ad: 'Takıldığım yerler', ne: 'Perdede T ile işaretlediğin yerlere sırayla gider.', es: 'çalış tekrar soru sınav çözüm perdesi', grup: 'Çalış', yap: takilan },
  ];
};

function Katman() {
  const b = useBaglam();
  const d = useDurum(b.belgeId);
  const { ref, transform: t } = usePage();
  const { belge } = useCapability(Yardim);
  const sayfalar = usePageList();
  const sahne = useStage();
  const secim = useSelection();
  const { koy } = useIsler();
  const kutu = useRef<HTMLDivElement>(null);
  const cizgi = useRef<HTMLDivElement>(null);
  const cizgiyiTut = useCallback((el: HTMLDivElement | null) => {
    cizgi.current = el;
    const birak = suruklenir(el);
    return () => {
      cizgi.current = null;
      birak?.();
    };
  }, []);
  const no = sayfalar.findIndex((p) => p.ref.objectNumber === ref.objectNumber) + 1;
  const boy = t.viewHeight / t.viewWidth;
  const yon = t.rotation as Yon;
  const s = d && no ? sayfasi(d, no) : null;
  useEffect(() => {
    if (s) void incele(belge, ref, s, yon, boy);
  }, [s, yon]);
  const duzen = s?.hazir ?? duzSayfa(boy);
  const acik = !s || acikMi(duzen, s.konum);
  // Kenar ekranın altına ya da üstüne kaçtıysa ortaya yakın bir yere alınır; görünüyorsa sayfa oynamaz.
  const goster = d && d.son === no && s?.hazir ? d.goster : 0;
  useEffect(() => {
    if (!goster || !cizgi.current) return;
    const z = requestAnimationFrame(() => {
      const k = cizgi.current?.getBoundingClientRect();
      const a = document.querySelector('.sahne')!.getBoundingClientRect();
      if (k && (k.top < a.top + 70 || k.top > a.top + a.height * 0.8)) sahne.scrollBy({ top: k.top - a.top - a.height * 0.45, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(z);
  }, [goster]);
  if (!d || !s) return null;

  const nokta = (e: { clientX: number; clientY: number }): [number, number] => {
    const k = kutu.current!.getBoundingClientRect();
    return [(e.clientX - k.left) / k.width, (e.clientY - k.top) / k.width];
  };
  /** Fareyle açılır ya da kapanır; açık yerde seçili metin kaldıysa bırakılır. */
  const cek = (e: { clientX: number; clientY: number }, satira: boolean) => {
    if (secim.hasSelection()) secim.clear();
    koy(d, no, noktada(duzen, nokta(e), satira));
  };
  const isaretler = takilanlar(b.dosya.yol, b.belgeId).filter((x) => x.sayfa === no && x.b < duzen.bolgeler.length);
  const cizgisi = (k: Konum) => {
    const g = duzen.bolgeler[k.b];
    const [x, y] = cevir(duzen, [g.x0, kenarY(duzen, k)]);
    return { left: `${x * 100}%`, top: `${(y / duzen.boy) * 100}%`, width: `${(g.x1 - g.x0) * 100}%`, rotate: `${duzen.egim}rad` };
  };
  return (
    // Sayfa döndürülmüş olsa da perde ekrandaki yukarıdan aşağıya iner.
    <div ref={kutu} className="cozum" data-sayfa={no} style={{ width: t.viewWidth, height: t.viewHeight, transform: `translate(-50%, -50%) rotate(${-yon}deg)` }}>
      {!acik &&
        ortulu(duzen, s.konum).map((k, i) => (
          <div
            key={i}
            ref={sayfayaGecmesin}
            className="cozum-ortu"
            style={{ clipPath: `polygon(${k.map(([x, y]) => `${x * 100}% ${(y / duzen.boy) * 100}%`).join()})` }}
            onClick={(e) => cek(e, true)}
          />
        ))}
      {isaretler.map((x) => (
        <i key={`${x.b}-${x.y}`} className="cozum-takilan" style={cizgisi(x)} title="Burada takıldın" />
      ))}
      {!acik && (
        <div
          ref={cizgiyiTut}
          className="cozum-kenar"
          data-son={d.son === no || undefined}
          style={cizgisi(s.konum)}
          title="Sürükle"
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && cek(e, false)}
        />
      )}
    </div>
  );
}

function Serit() {
  const b = useBaglam();
  const d = useDurum(b.belgeId);
  const isler = useIsler();
  const son = useRef({ b, isler });
  son.current = { b, isler };
  const isaretle = (x: Durum) => void son.current.isler.isaretle(x).catch((h) => son.current.b.bildir(typeof h === 'string' ? h : 'İşaretlenemedi.'));
  useEffect(() => {
    if (!d) return;
    // Sahnenin ok tuşuyla kaydırmasından ve araç kısayollarından önce yakalanır.
    const t = (e: KeyboardEvent) => {
      const h = e.target as HTMLElement;
      if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('[aria-modal=true], .arac-menusu') || h.closest?.('input,textarea,select,[contenteditable=true]')) return;
      const { isler } = son.current;
      const dugmede = h.matches?.('button:focus-visible') && (e.key === ' ' || e.key === 'Enter');
      const is =
        dugmede ? null
        : e.key === ' ' && e.shiftKey ? () => isler.geri(d)
        : e.key === ' ' || e.key === 'ArrowDown' ? () => isler.ileri(d, false)
        : e.key === 'Enter' ? () => isler.ileri(d, true)
        : e.key === 'ArrowUp' ? () => isler.geri(d)
        : e.key.toLocaleLowerCase('tr') === 't' ? () => !e.repeat && isaretle(d)
        : e.key === 'Escape' ? () => kapat(b.belgeId)
        : null;
      if (!is) return;
      e.preventDefault();
      e.stopPropagation();
      void is();
    };
    addEventListener('keydown', t, true);
    return () => removeEventListener('keydown', t, true);
  }, [d, b.belgeId]);
  if (!d) return null;
  const l = takilanlar(b.dosya.yol, b.belgeId);
  const sira = d.su ? l.findIndex((x) => ayni(x, d.su!)) + 1 : 0;
  return (
    // Fareyle basılan düğme odağı almaz; Boşluk perdeyi açmayı sürdürür.
    <div className="karart-serit cozum-serit" role="toolbar" aria-label="Çözüm perdesi" onMouseDown={(e) => e.preventDefault()}>
      <strong role="status">{sira ? `Takıldığın ${sira}/${l.length}` : <>Boşluk: satır · Enter: paragraf · ↑: geri</>}</strong>
      {sira > 0 && (
        <button className="dolu" onClick={() => isler.cozdum(d)} title="Bu işareti kaldırır">
          Çözdüm
        </button>
      )}
      <button className="yazi" onClick={() => isaretle(d)} title="Perdenin durduğu yeri işaretler (T)">
        Takıldım
      </button>
      {l.length > 0 && (
        <button className="yazi" onClick={() => b.arac('takilanlar')} title="Takıldığın yerlere sırayla gider">
          {sira ? 'Sıradaki' : `Takıldıklarım (${l.length})`}
        </button>
      )}
      <button className="yazi" onClick={() => kapat(b.belgeId)}>
        Bitir
      </button>
    </div>
  );
}

export const perde: Modul = { useAraclar, Katman, Sabit: Serit };
