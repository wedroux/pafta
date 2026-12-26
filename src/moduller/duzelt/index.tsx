import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { PageRef } from '@embedpdf/core';
import { Anchored } from '@embedpdf/react/anchored';
import { useInteraction, useInteractionState } from '@embedpdf/react/interaction';
import { usePageEdit } from '@embedpdf/react/page-edit';
import { usePage, usePageList } from '@embedpdf/react/runtime';
import { useBaglam, type Arac, type Modul } from '../../modul';
import { sayfayaGecmesin } from '../../ortak/basis';
import { kisitDenetle } from '../koruma/belge';
import type { Onizleme, Sayfa } from './uygula';
import './stil.css';

type SayfaDurumu = {
  ref: PageRef;
  sayfa: Sayfa | null;
  hata: string;
  /** Satır sırası → yeni metin. */
  degisen: Map<number, string>;
  onizleme: Onizleme[];
};
type Durum = { sayfalar: Map<number, SayfaDurumu>; secili: { no: number; satir: number; ilk: string | undefined } | null; hata: string; suruyor: boolean };

// Sekme değişince düzeltmeler kaybolmasın diye belge başına burada tutulur; kayıt yoksa araç kapalıdır.
const durumlar = new Map<string, Durum>();
const dinleyen = new Set<() => void>();
let surum = 0;
const duyur = () => (surum++, dinleyen.forEach((f) => f()));
const useDurum = (id: string) => (useSyncExternalStore((f) => (dinleyen.add(f), () => dinleyen.delete(f)), () => surum), durumlar.get(id));

function kapat(id: string) {
  for (const s of durumlar.get(id)?.sayfalar.values() ?? []) s.onizleme.forEach((o) => URL.revokeObjectURL(o.url));
  durumlar.delete(id);
  duyur();
}
const adet = (d: Durum) => [...d.sayfalar.values()].reduce((n, s) => n + s.degisen.size, 0);
const yazisi = (h: unknown, yoksa: string) => (console.warn(h), typeof h === 'string' ? h : yoksa);

const useAraclar = (): Arac[] => {
  const etkilesim = useInteraction();
  return [
    {
      id: 'yazi-duzelt',
      ad: 'Yazıyı düzelt',
      ne: 'PDF’in kendi yazısını değiştirir: satıra tıkla, yaz.',
      es: 'metin düzenle değiştir edit yazı sil ekle',
      tus: 'Y',
      grup: 'Sayfa düzeni',
      yap: async (b) => {
        const d = durumlar.get(b.belgeId);
        if (d) return adet(d) || kapat(b.belgeId);
        await kisitDenetle(b);
        etkilesim.activateTool('pointer');
        durumlar.set(b.belgeId, { sayfalar: new Map(), secili: null, hata: '', suruyor: false });
        duyur();
      },
    },
  ];
};

/** Yazdıkça sonucu sayfada gösterir. Yavaş belgede ara hâller atlanır, son yazılan mutlaka çizilir. */
const siradaki = new WeakMap<SayfaDurumu, number>();
function tazele(s: SayfaDurumu, bekle: number) {
  const ben = (siradaki.get(s) ?? 0) + 1;
  siradaki.set(s, ben);
  setTimeout(async () => {
    if (siradaki.get(s) !== ben) return;
    let yeni: Onizleme[] = [];
    let hata = '';
    try {
      if (s.degisen.size) yeni = await (await import('./uygula')).onizle(s.sayfa!, [...s.degisen].map(([satir, metin]) => ({ satir, metin })), 4);
    } catch (h) {
      hata = yazisi(h, 'Bu yazı değiştirilemedi.');
    }
    if (siradaki.get(s) !== ben) return yeni.forEach((o) => URL.revokeObjectURL(o.url));
    s.onizleme.forEach((o) => URL.revokeObjectURL(o.url));
    s.onizleme = yeni;
    s.hata = hata;
    duyur();
  }, bekle);
}

function Katman() {
  const b = useBaglam();
  const d = useDurum(b.belgeId);
  const { ref, transform } = usePage();
  const pe = usePageEdit();
  const { activeToolId } = useInteractionState();
  const no = ref.objectNumber;
  const acik = !!d;
  useEffect(() => {
    if (!acik || durumlar.get(b.belgeId)!.sayfalar.has(no)) return;
    const s: SayfaDurumu = { ref, sayfa: null, hata: '', degisen: new Map(), onizleme: [] };
    durumlar.get(b.belgeId)!.sayfalar.set(no, s);
    void (async () => {
      try {
        const { sayfaAc } = await import('./uygula');
        s.sayfa = await sayfaAc(await pe.extract([ref]));
      } catch (h) {
        s.hata = yazisi(h, 'Bu sayfanın yazısı okunamadı.');
      }
      duyur();
    })();
  }, [acik, no]);
  const s = d?.sayfalar.get(no);
  if (!d || !s?.sayfa || activeToolId !== 'pointer') return null;
  const k = transform.viewScale;
  const yer = (r: { x: number; y: number; width: number; height: number }) => ({ left: r.x * k, top: r.y * k, width: r.width * k, height: r.height * k });
  return (
    <div className="duzelt">
      {s.onizleme.map((o) => (
        <div key={o.satir} style={yer(o.kutu)}>
          <img src={o.url} alt="" />
        </div>
      ))}
      {s.sayfa.model.satirlar.map((x, i) => {
        const secili = d.secili?.no === no && d.secili.satir === i;
        return (
          <button
            key={i}
            ref={sayfayaGecmesin}
            aria-label={`Düzelt: ${s.degisen.get(i) ?? x.metin}`}
            aria-pressed={secili}
            data-degisti={s.degisen.has(i) || undefined}
            style={yer(s.onizleme.find((o) => o.satir === i)?.kutu ?? s.sayfa!.kutular[i])}
            onClick={() => {
              d.secili = { no, satir: i, ilk: s.degisen.get(i) };
              duyur();
            }}
          />
        );
      })}
    </div>
  );
}

/** Tıklanan satırın hemen altında açılan yazı kutusu. */
function Ustluk() {
  const d = useDurum(useBaglam().belgeId);
  const s = d?.secili && d.sayfalar.get(d.secili.no);
  if (!d?.secili || !s?.sayfa) return null;
  const { satir, no } = d.secili;
  const kutu = s.onizleme.find((o) => o.satir === satir)?.kutu ?? s.sayfa.kutular[satir];
  return (
    <Anchored anchor={{ page: s.ref, bounds: kutu }} placement="bottom-start" gap={6}>
      <Kutu key={`${no}-${satir}`} d={d} s={s} satir={satir} />
    </Anchored>
  );
}

function Kutu({ d, s, satir }: { d: Durum; s: SayfaDurumu; satir: number }) {
  const { metin: eski } = s.sayfa!.model.satirlar[satir];
  const metin = s.degisen.get(satir) ?? eski;
  const kutu = useRef<HTMLInputElement>(null);
  // Balon ilk çizimde yerini ölçer; odak bir sonraki karede verilir.
  useEffect(() => {
    const z = requestAnimationFrame(() => kutu.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(z);
  }, []);
  const yaz = (y: string | undefined, bekle: number) => {
    if (y === undefined || y === eski) s.degisen.delete(satir);
    else s.degisen.set(satir, y);
    tazele(s, bekle);
    duyur();
  };
  const bitir = () => {
    d.secili = null;
    duyur();
  };
  const tasiyor = s.onizleme.find((o) => o.satir === satir)?.tasiyor;
  return (
    <form
      className="duzelt-kutu"
      onSubmit={(e) => {
        e.preventDefault();
        bitir();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.stopPropagation();
        yaz(d.secili!.ilk, 0);
        bitir();
      }}
    >
      <div>
        <input ref={kutu} aria-label="Yazının yeni hâli" value={metin} spellCheck={false} style={{ width: `${Math.max(24, metin.length + 2)}ch` }} onChange={(e) => yaz(e.target.value.replaceAll('\u00a0', ' '), 180)} />
        <button className="dolu">Tamam</button>
      </div>
      {s.hata ? (
        <p className="hata" role="alert">
          {s.hata}
        </p>
      ) : (
        tasiyor && <p role="status">Yeni yazı yerine sığmıyor; yanındakinin üstüne ya da kenara taşıyor.</p>
      )}
    </form>
  );
}

function Serit() {
  const b = useBaglam();
  const d = useDurum(b.belgeId);
  const sayfalar = usePageList();
  const etkilesim = useInteraction();
  const n = d ? adet(d) : 0;
  const bos = d && !n && !d.secili;
  useEffect(() => {
    if (!bos) return;
    const t = (e: KeyboardEvent) => e.key === 'Escape' && !document.querySelector('[aria-modal=true]') && !(e.target as Element).closest?.('input,textarea') && kapat(b.belgeId);
    addEventListener('keydown', t);
    return () => removeEventListener('keydown', t);
  }, [bos, b.belgeId]);
  if (!d) return null;
  const s = d.sayfalar.get(sayfalar[b.sayfa - 1]?.ref.objectNumber);
  const uygula = async () => {
    d.suruyor = true;
    d.secili = null;
    d.hata = '';
    duyur();
    try {
      const { hepsiniYaz } = await import('./uygula');
      const l = [...d.sayfalar]
        .map(([no, x]) => ({ sira: sayfalar.findIndex((p) => p.ref.objectNumber === no), s: x.sayfa!, degisenler: [...x.degisen].map(([satir, metin]) => ({ satir, metin })) }))
        .filter((x) => x.sira >= 0 && x.degisenler.length);
      const veri = await hepsiniYaz(await b.veri(), b.dosya.sifre, l);
      kapat(b.belgeId);
      b.yeniBelge(`${b.ad}-duzeltilmis`, veri, b.dosya.sifre);
      b.bildir(n === 1 ? 'Yazı düzeltildi. Yeni belgeyi kaydet.' : `${n} yazı düzeltildi. Yeni belgeyi kaydet.`);
    } catch (h) {
      d.hata = yazisi(h, 'Düzeltme yazılamadı. Belge olduğu gibi duruyor.');
      d.suruyor = false;
      duyur();
    }
  };
  const sorunlu = [...d.sayfalar.values()].some((x) => x.hata && x.degisen.size);
  const ne = d.suruyor
    ? 'Yazılıyor…'
    : d.hata || (n ? `${n} yazı değişti` : !s || (!s.sayfa && !s.hata) ? 'Sayfa okunuyor…' : s.hata || (s.sayfa!.model.satirlar.length ? 'Değiştireceğin satıra tıkla' : 'Bu sayfada değiştirilebilecek yazı yok, taranmış olabilir'));
  return (
    <div className="karart-serit duzelt-serit" role="toolbar" aria-label="Yazıyı düzelt">
      <strong role="status">{ne}</strong>
      <button className="dolu" disabled={!n || d.suruyor || sorunlu} onClick={() => void uygula()}>
        Uygula
      </button>
      <button
        className="yazi"
        disabled={d.suruyor}
        onClick={() => {
          etkilesim.activateTool('pointer');
          kapat(b.belgeId);
        }}
      >
        {n ? 'Vazgeç' : 'Bitir'}
      </button>
    </div>
  );
}

export const duzelt: Modul = { useAraclar, Katman, Ustluk, Sabit: Serit };
