import { useCallback, useEffect, useRef, useState } from 'react';
import { useDocument, useDocuments, useDocumentsState } from '@embedpdf/react/runtime';
import { Stage, useStage, useStageSettings, useStageState } from '@embedpdf/react/stage';
import { RenderLayer } from '@embedpdf/react/render';
import { useInteraction } from '@embedpdf/react/interaction';
import { SelectionClipboard, SelectionLayer } from '@embedpdf/react/selection';
import { SearchLayer, useSearch, useSearchState } from '@embedpdf/react/search';
import { useAnnotationState } from '@embedpdf/react/annotation';
import { FormLayer } from '@embedpdf/react/form';
import { LinkLayer } from '@embedpdf/react/link';
import { useHistory } from '@embedpdf/react/history';
import { sonlar, sonSil, sonYaz, type Dosya } from './dosya';
import { AracCubugu, useCubuk } from './AracCubugu';
import { AracMenusu, IS_SIRASI } from './AracMenusu';
import { Komutlar, type Komut } from './Komutlar';
import { BaglamKabi, useBaglam, type Arac, type Baglam } from './modul';
import { moduller } from './moduller';
import { Yazdir } from './yazdir/Yazdir';
import { CubukDugmeleri } from './moduller/isaret';
import { YAKIN } from './motor';
import { Simge } from './Simge';
import { TemaDugmesi, temaDegistir } from './Tema';

/** Kaldığı sayfaya bir kez dönülür; sekme değişince belge kendi yerini zaten korur. */
const yerineDonen = new Set<string>();

export function Bekle({ dosya, kapat }: { dosya: Dosya; kapat: () => void }) {
  const belge = useDocumentsState((s) => s.documents.find((d) => d.id === s.activeId));
  const belgeler = useDocuments();
  const [sifre, setSifre] = useState('');
  const [yanlis, setYanlis] = useState(false);
  useEffect(() => {
    if (belge?.status === 'error' && dosya.yol) sonSil(dosya.yol);
  }, [belge?.status, dosya.yol]);
  // Parolalı belgeden üretilen sekme parolayı yanında getirir, yeniden sorulmaz.
  const [kendi, setKendi] = useState(!!dosya.sifre);
  useEffect(() => {
    if (belge?.status !== 'locked' || !kendi) return;
    let kalan = 20;
    const dene = () =>
      belgeler.unlock(belge.id, { password: dosya.sifre! }).catch(() => {
        // Motor "kilitli" dediği anda açma işini henüz bitirmemiş olabilir; o sırada parola almaz.
        if (--kalan) z = window.setTimeout(dene, 50);
        else setKendi(false);
      });
    let z = window.setTimeout(dene);
    return () => clearTimeout(z);
  }, [belge?.status, kendi]);

  return (
    <div className="bekle">
      {belge?.status === 'error' ? (
        <>
          <strong>{dosya.ad} açılamadı</strong>
          <p>Dosya taşınmış, silinmiş ya da bozuk olabilir.</p>
        </>
      ) : belge?.status === 'locked' && !kendi ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            belgeler.unlock(belge.id, { password: sifre }).then(
              () => void (dosya.sifre = sifre),
              () => setYanlis(true),
            );
          }}
        >
          <strong>Bu belge şifreli</strong>
          <input type="password" autoFocus aria-label="Belge şifresi" value={sifre} onChange={(e) => setSifre(e.target.value)} />
          <button className="dolu">Aç</button>
          {yanlis && <p>Şifre uymadı, yeniden dene.</p>}
        </form>
      ) : (
        <p>{dosya.ad} açılıyor…</p>
      )}
      <button className="yazi" onClick={kapat}>
        Kapat
      </button>
    </div>
  );
}

type BelgeOzellik = {
  dosya: Dosya;
  kaydedildi: boolean;
  kaydediyor: boolean;
  yaz: () => void;
  farkliYaz: () => void;
  sec: () => void;
  kapat: () => void;
  baglam: Pick<Baglam, 'veri' | 'yeniBelge' | 'bildir'>;
};

/** Belgenin kabuğu: araçlara verilen bağlamı kurar. */
export function Belge(o: BelgeOzellik) {
  const { id } = useDocument();
  const { currentPageIndex, pageCount } = useStageState();
  const [panel, setPanel] = useState<string | null>(null);
  const [pencere, setPencere] = useState<Arac | null>(null);
  const liste = useRef<Arac[]>([]);
  const baglam = useRef<Baglam>(null!);
  const arac = useCallback((aranan: string) => {
    const a = liste.current.find((x) => x.id === aranan);
    if (a?.Pencere) setPencere(a);
    else if (a) void Promise.resolve(a.yap?.(baglam.current)).catch((h) => baglam.current.bildir(typeof h === 'string' ? h : `${a.ad} olmadı. Belge olduğu gibi duruyor.`));
  }, []);
  baglam.current = {
    ...o.baglam,
    belgeId: id,
    dosya: o.dosya,
    ad: o.dosya.ad.replace(/\.pdf$/i, ''),
    sayfa: currentPageIndex + 1,
    toplam: pageCount,
    arac,
    panel: setPanel,
    acikPanel: panel,
  };
  return (
    <BaglamKabi.Provider value={baglam.current}>
      <Okuma {...o} liste={liste} />
      {pencere?.Pencere && <pencere.Pencere kapat={() => setPencere(null)} />}
    </BaglamKabi.Provider>
  );
}

const paneller = moduller.flatMap((m) => m.paneller ?? []);

function Okuma({ dosya, kaydedildi, kaydediyor, yaz, farkliYaz, sec, kapat, liste }: BelgeOzellik & { liste: React.RefObject<Arac[]> }) {
  const belge = useDocument();
  const b = useBaglam();
  const sahne = useStage();
  const { spread } = useStageSettings();
  const { currentPageIndex, pageCount, zoomLevel } = useStageState();
  const etkilesim = useInteraction();
  const { editing } = useAnnotationState();
  const gecmis = useHistory();
  const [arama, setArama] = useState<string | null>(null);
  const [komut, setKomut] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [gece, setGece] = useState(() => localStorage.getItem('pafta-gece') === '1');
  const cubuk = useCubuk();
  const geceDegis = () => {
    setGece(!gece);
    localStorage.setItem('pafta-gece', gece ? '0' : '1');
  };

  useEffect(() => {
    if (!pageCount || yerineDonen.has(belge.id)) return;
    yerineDonen.add(belge.id);
    const s = sonlar().find((x) => x.yol === dosya.yol);
    if (s && s.sayfa > 1) sahne.goToPage(Math.min(s.sayfa, pageCount) - 1, { behavior: 'instant' });
  }, [pageCount, sahne, dosya.yol, belge.id]);
  useEffect(() => {
    if (!dosya.yol || !pageCount) return;
    const z = setTimeout(
      () => sonYaz({ yol: dosya.yol!, ad: dosya.ad, sayfa: currentPageIndex + 1, toplam: pageCount, an: Date.now() }),
      400,
    );
    return () => clearTimeout(z);
  }, [currentPageIndex, pageCount, dosya]);

  // Açılış ekranında seçilen iş, belge hazır olunca bir kez başlar.
  useEffect(() => {
    const { sonra } = dosya;
    if (!pageCount || !sonra) return;
    dosya.sonra = undefined;
    if (paneller.some((p) => p.id === sonra)) b.panel(sonra);
    else b.arac(sonra);
  }, [pageCount, dosya]);

  const git = useCallback((n: number) => sahne.goToPage(n - 1, { behavior: 'instant' }), [sahne]);
  const AcikPanel = paneller.find((p) => p.id === b.acikPanel)?.Bilesen;

  const araclar: Arac[] = [
    // Modül listesi sabit olduğundan kancaların sırası da sabittir.
    ...moduller.flatMap((m) => m.useAraclar()),
    { id: 'gece', ad: gece ? 'Gündüz kâğıdı' : 'Gece kâğıdı', ne: 'Sayfalar ekranda koyu görünür, dosya değişmez.', es: 'koyu karanlık sayfa', tus: 'G', grup: 'Görünüm', yap: geceDegis },
    { id: 'cift', ad: spread === 'none' ? 'İki sayfa yan yana' : 'Tek sayfa', es: 'görünüm', grup: 'Görünüm', yap: () => sahne.updateSettings({ spread: spread === 'none' ? 'odd' : 'none' }) },
    { id: 'genislik', ad: 'Genişliğe sığdır', tus: 'Ctrl 0', es: 'yakınlaştır', grup: 'Görünüm', yerinde: true, yap: () => sahne.fitWidth() },
    { id: 'tam-sayfa', ad: 'Sayfayı sığdır', es: 'yakınlaştır tam sayfa', grup: 'Görünüm', yap: () => sahne.fitPage() },
    { id: 'gercek', ad: 'Gerçek boyut', es: 'yakınlaştır %100', grup: 'Görünüm', yap: () => sahne.zoomTo(1) },
    { id: 'gorunum-dondur', ad: 'Görünümü döndür', ne: 'Yalnız ekranda; sayfayı kalıcı döndürmez.', es: 'çevir', grup: 'Görünüm', yap: () => sahne.rotateViewBy(90) },
    { id: 'tema', ad: 'Temayı değiştir', es: 'koyu açık gece', grup: 'Görünüm', yerinde: true, yap: temaDegistir },
    { id: 'kaydet', ad: 'Kaydet', tus: 'Ctrl S', grup: 'Belge', yerinde: true, yap: yaz },
    { id: 'farkli-kaydet', ad: 'Farklı kaydet', ne: 'Başka adla ya da başka yere.', tus: 'Ctrl Shift S', es: 'kopya', grup: 'Belge', yap: farkliYaz },
    { id: 'yazdir', ad: 'Yazdır', tus: 'Ctrl P', es: 'print yazıcı kitapçık poster', grup: 'Belge', yerinde: true, Pencere: Yazdir },
    { id: 'ac', ad: 'PDF aç', tus: 'Ctrl O', grup: 'Belge', yerinde: true, yap: sec },
    { id: 'kapat', ad: 'Belgeyi kapat', tus: 'Ctrl W', grup: 'Belge', yerinde: true, yap: kapat },
  ];
  liste.current = araclar;
  const acilir = { araclar, acik: menu, ac: setMenu };

  const komutlar: Komut[] = [
    ...araclar.map((a) => ({ ad: a.ad, tus: a.tus, es: `${a.es ?? ''} ${a.grup}`, yap: () => b.arac(a.id) })),
    ...paneller.map((p) => ({ ad: p.ad, es: 'panel', yap: () => b.panel(b.acikPanel === p.id ? null : p.id) })),
    { ad: 'Araç çubuğunu sola al', es: 'dikey taşı kenar', yap: () => cubuk.koy({ kenar: 'sol', oran: 0.5 }) },
    { ad: 'Araç çubuğunu sağa al', es: 'dikey taşı kenar', yap: () => cubuk.koy({ kenar: 'sag', oran: 0.5 }) },
    { ad: 'Araç çubuğunu alta al', es: 'yatay taşı kenar', yap: () => cubuk.koy({ kenar: 'alt', oran: 0.5 }) },
    { ad: 'Geri al', tus: 'Ctrl Z', yap: () => gecmis.undo() },
    { ad: 'Yinele', tus: 'Ctrl Y', yap: () => gecmis.redo() },
  ];

  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal=true]')) return;
      const yaziyor = (e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable=true]');
      const k = e.key.toLocaleLowerCase('tr');
      if (e.ctrlKey && k === 's') return e.preventDefault(), void (!kaydediyor && (e.shiftKey ? farkliYaz() : yaz()));
      if (e.ctrlKey && k === 'p') return e.preventDefault(), b.arac('yazdir');
      if (e.ctrlKey && k === 'k') return e.preventDefault(), setKomut(true);
      if (e.ctrlKey && k === 'f') return e.preventDefault(), setArama((x) => x ?? '');
      if (e.ctrlKey && (k === '+' || k === '=')) return e.preventDefault(), sahne.zoomIn();
      if (e.ctrlKey && k === '-') return e.preventDefault(), sahne.zoomOut();
      if (e.ctrlKey && k === '0') return e.preventDefault(), sahne.fitWidth();
      if (yaziyor || editing) return;
      if (e.ctrlKey && k === 'z') return e.preventDefault(), e.shiftKey ? gecmis.redo() : gecmis.undo();
      if (e.ctrlKey && k === 'y') return e.preventDefault(), gecmis.redo();
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Escape') return setArama(null), etkilesim.activateTool('pointer');
      if (e.key === 'ArrowRight' || e.key === 'PageDown') return e.preventDefault(), sahne.nextPage();
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') return e.preventDefault(), sahne.previousPage();
      const a = liste.current.find((x) => x.tus?.length === 1 && x.tus.toLocaleLowerCase('tr') === k);
      if (a) b.arac(a.id);
    };
    addEventListener('keydown', t);
    return () => removeEventListener('keydown', t);
  }, [yaz, farkliYaz, b.arac, liste, editing, gecmis, etkilesim, sahne, kaydediyor]);

  return (
    <div className="okuma">
      <header className="ust" data-arama={arama !== null || undefined}>
        {paneller.map((p) => (
          <button key={p.id} className="ikon" aria-pressed={b.acikPanel === p.id} onClick={() => b.panel(b.acikPanel === p.id ? null : p.id)} title={p.ad} aria-label={p.ad}>
            <Simge ad={p.simge} />
          </button>
        ))}
        <span className="ayrac" />
        <div className="menuler">
          {IS_SIRASI.map((ad) => (
            <AracMenusu key={ad} ad={ad} {...acilir} />
          ))}
        </div>
        {/* Dar pencerede yukarıdaki düğmeler saklanır, hepsi bu tek menüde toplanır. */}
        <div className="toplu">
          <AracMenusu ad="Araçlar" konular={IS_SIRASI} {...acilir} />
        </div>
        {arama !== null && <Arama key={arama} ilk={arama} kapat={() => setArama(null)} />}
        <span className="bosluk" />
        <SayfaKutusu sayfa={currentPageIndex + 1} toplam={pageCount} git={git} />
        <div className="grup">
          <button className="ikon" onClick={() => sahne.zoomOut()} title="Uzaklaştır" aria-label="Uzaklaştır">
            <Simge ad="eksi" />
          </button>
          <YuzdeKutusu oran={zoomLevel} ayarla={(o) => sahne.zoomTo(o)} />
          <button className="ikon" onClick={() => sahne.zoomIn()} title="Yakınlaştır" aria-label="Yakınlaştır">
            <Simge ad="arti" />
          </button>
          <button className="ikon" onClick={() => sahne.fitWidth()} title="Genişliğe sığdır (Ctrl 0)" aria-label="Genişliğe sığdır">
            <Simge ad="sigdir" />
          </button>
          <AracMenusu ad="Görünüm" simge="asagi" {...acilir} />
        </div>
        <button className="ikon" aria-pressed={arama !== null} onClick={() => setArama(arama === null ? '' : null)} title="Ara (Ctrl F)" aria-label="Ara">
          <Simge ad="ara" />
        </button>
        <button className="komut" onClick={() => setKomut(true)} title="Tüm komutlar">
          Ctrl K
        </button>
        <TemaDugmesi />
        <button className="ikon" onClick={() => b.arac('yazdir')} title="Yazdır (Ctrl P)" aria-label="Yazdır">
          <Simge ad="yazdir" />
        </button>
        <button className="dolu" disabled={kaydedildi || kaydediyor} onClick={yaz} title="Ctrl S">
          {kaydediyor ? 'Kaydediliyor' : kaydedildi ? 'Kayıtlı' : 'Kaydet'}
        </button>
      </header>

      {AcikPanel && (
        <aside className="panel" data-panel={b.acikPanel}>
          <AcikPanel />
        </aside>
      )}

      <Stage
        className={gece ? 'sahne gece' : 'sahne'}
        overlay={
          <>
            <SelectionClipboard />
            {moduller.map((m, i) => m.Ustluk && <m.Ustluk key={i} />)}
          </>
        }
      >
        {() => (
          <>
            <div className="kagit">
              <RenderLayer />
            </div>
            <SearchLayer />
            <SelectionLayer />
            <LinkLayer />
            <FormLayer />
            {moduller.map((m, i) => m.Katman && <m.Katman key={i} />)}
          </>
        )}
      </Stage>
      {moduller.map((m, i) => m.Sabit && <m.Sabit key={i} />)}

      <AracCubugu {...cubuk}>
        <CubukDugmeleri />
      </AracCubugu>

      {komut && <Komutlar komutlar={komutlar} toplam={pageCount} git={git} ara={setArama} kapat={() => setKomut(false)} />}
    </div>
  );
}

function SayfaKutusu({ sayfa, toplam, git }: { sayfa: number; toplam: number; git: (n: number) => void }) {
  const [yazi, setYazi] = useState<string | null>(null);
  const bitir = () => {
    const n = parseInt(yazi ?? '', 10);
    if (n) git(Math.min(toplam, Math.max(1, n)));
    setYazi(null);
  };
  return (
    <label className="sayfa">
      <input
        aria-label="Sayfa"
        inputMode="numeric"
        value={yazi ?? sayfa}
        style={{ width: `${String(toplam).length + 1.4}ch` }}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setYazi(e.target.value)}
        onBlur={bitir}
        onKeyDown={(e) => {
          // Aynı numara yazılınca değer değişmez; Enter yine de sayfanın başına götürür.
          if (e.key === 'Enter') {
            if (yazi === null) git(sayfa);
            e.currentTarget.blur();
          }
          if (e.key === 'Escape') setYazi(null);
        }}
      />
      / {toplam}
    </label>
  );
}

/** Yakınlaştırma yüzdesi: tıkla, sayıyı yaz, Enter. */
function YuzdeKutusu({ oran, ayarla }: { oran: number; ayarla: (o: number) => void }) {
  const [yazi, setYazi] = useState<string | null>(null);
  const vazgec = useRef(false);
  const bitir = () => {
    const n = parseFloat((yazi ?? '').replace('%', '').replace(',', '.'));
    if (!vazgec.current && n > 0) ayarla(Math.min(YAKIN.max, Math.max(YAKIN.min, n / 100)));
    vazgec.current = false;
    setYazi(null);
  };
  return (
    <label className="yuzde" title={`Yüzdeyi yaz (${YAKIN.min * 100} ile ${YAKIN.max * 100} arası)`}>
      %
      <input
        aria-label="Yakınlaştırma yüzdesi"
        inputMode="decimal"
        value={yazi ?? Math.round(oran * 100)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setYazi(e.target.value)}
        onBlur={bitir}
        onKeyDown={(e) => {
          if (e.key === 'Escape') vazgec.current = true;
          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

function Arama({ ilk, kapat }: { ilk: string; kapat: () => void }) {
  const ara = useSearch();
  const { hitCount, activeHitIndex, status, query } = useSearchState();
  useEffect(() => {
    if (ilk) void ara.search({ text: ilk }).catch(() => {});
    return () => void ara.search({ text: '' }).catch(() => {});
  }, [ara, ilk]);
  // Yazdıkça ilk sonuca götür; Enter sonrakine geçer.
  const bulundu = hitCount > 0;
  useEffect(() => {
    if (!bulundu) return;
    const z = setTimeout(() => ara.goToHit(Math.max(0, activeHitIndex)), 250);
    return () => clearTimeout(z);
  }, [bulundu, query, ara]);
  return (
    <form
      className="arama"
      onSubmit={(e) => {
        e.preventDefault();
        ara.nextHit();
      }}
      onKeyDown={(e) => e.key === 'Escape' && kapat()}
    >
      <input autoFocus defaultValue={ilk} placeholder="Belgede ara" aria-label="Belgede ara" onChange={(e) => void ara.search({ text: e.target.value }).catch(() => {})} />
      <span>{hitCount ? `${activeHitIndex + 1}/${hitCount}` : status === 'searching' ? '…' : query ? 'Yok' : ''}</span>
      <button type="button" className="ikon" onClick={() => ara.previousHit()} aria-label="Önceki">
        <Simge ad="yukari" boy={16} />
      </button>
      <button className="ikon" aria-label="Sonraki">
        <Simge ad="asagi" boy={16} />
      </button>
    </form>
  );
}
