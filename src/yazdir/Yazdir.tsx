import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useDocuments } from '@embedpdf/react/runtime';
import { useStage } from '@embedpdf/react/stage';
import { useBaglam } from '../modul';
import { motorAc } from '../moduller/cikti/yapi';
import { sayfaAraligi } from '../ortak/aralik';
import { Alan, Pencere, Secenek } from '../ortak/Pencere';
import { Simge } from '../Simge';
import { Onizleme } from './Onizleme';
import { ciktiYeri, kagitBul, yaziciBilgi, yaziciOzellik, yaziciPaylar, yazicilar, yazdir, yazdirDur, type Bilgi, type YaziciAdi } from './yazici';
import { COKLU, yerlestir, type Kagit, type Sayfa, type Secim } from './yerlesim';
import './stil.css';

type Belge = Awaited<ReturnType<typeof motorAc>>;
type SayfaBilgisi = Awaited<ReturnType<Belge['pages']['list']>>['pages'][number];

/** Yazıcıya bağlı seçimler hatırlanır; sayfa ve ölçek seçimi her belgede baştan başlar. */
type Hatira = { yazici?: string; kagit?: Record<string, number>; gri?: boolean; toner?: boolean; cift?: number };
const hatirla = (): Hatira => {
  try {
    return JSON.parse(localStorage.getItem('pafta-yazdir') ?? '{}');
  } catch {
    return {};
  }
};

const ILK: Secim = { duzen: 'boyut', yon: 'oto', boyut: 'daralt', olcek: 100, posterOlcek: 200, ortusme: 5, kesimIzi: false, etiket: false, coklu: 2, sira: 'yatay', cerceve: false, cilt: 'sol', yuzler: 'iki', ters: false, ciftYuz: false };
const mm = (p: number) => ((p * 25.4) / 72).toLocaleString('tr', { maximumFractionDigits: 1 });

function gorunen(s: SayfaBilgisi): { w: number; h: number } {
  const u = s.userUnit || 1;
  const [w, h] = [s.size.width * u, s.size.height * u];
  return s.rotation % 180 ? { w: h, h: w } : { w, h };
}

/** Baskıya giden PDF: seçilen sayfalar, işaretleri ve form yazıları sayfaya geçmiş hâlde. */
async function baskiPdf(d: Belge, l: SayfaBilgisi[], isaretli: boolean, dpi: 150 | 300 | null, ilerle: (n: number) => void): Promise<Uint8Array> {
  if (!dpi) return d.pages.extract(l.map((s) => s.ref), { flatten: { usage: 'print' }, includeAnnotations: isaretli, includeFormFields: true });
  // Sahibi kopyaya ya da yüksek kaliteye izin vermemiş: motor yalnız izin verdiği çözünürlükte resim verir.
  const { PDFDocument } = await import('@cantoo/pdf-lib');
  const p = await PDFDocument.create();
  for (const [i, s] of l.entries()) {
    ilerle(i);
    const { w, h } = gorunen(s);
    const r = await d.page(s.ref).render.image({ usage: 'print', viewport: { kind: 'dpi', dpi }, includeAnnotations: isaretli, includeFormFields: true, format: 'png' });
    p.addPage([w, h]).drawImage(await p.embedPng(await (await r.blob()).arrayBuffer()), { x: 0, y: 0, width: w, height: h });
  }
  return p.save();
}

const Onay = ({ ad, deger, sec, pasif, ne }: { ad: string; deger: boolean; sec: (d: boolean) => void; pasif?: boolean; ne?: string }) => (
  <label className="onay" title={ne} data-pasif={pasif || undefined}>
    <input type="checkbox" checked={deger} disabled={pasif} onChange={(e) => sec(e.target.checked)} />
    {ad}
  </label>
);

const Bolum = ({ ad, children }: { ad: string; children: ReactNode }) => (
  <section>
    <h2>{ad}</h2>
    {children}
  </section>
);

/** Yazarken boş kalabilen sayı kutusu; dışarıya yalnız sınır içindeki değer gider. */
function Sayi({ ad, deger, sec, az, cok, birim }: { ad: string; deger: number; sec: (n: number) => void; az: number; cok: number; birim?: string }) {
  const [yazi, setYazi] = useState<string | null>(null);
  return (
    <label className="sayi">
      <span>{ad}</span>
      <input
        inputMode="decimal"
        value={yazi ?? String(deger).replace('.', ',')}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setYazi(e.target.value);
          const n = parseFloat(e.target.value.replace(',', '.'));
          if (n >= az && n <= cok) sec(n);
        }}
        onBlur={() => setYazi(null)}
        onKeyDown={(e) => {
          const yon = { ArrowUp: 1, ArrowDown: -1 }[e.key];
          if (!yon) return;
          e.preventDefault();
          setYazi(null);
          sec(Math.min(cok, Math.max(az, Math.round(deger) + yon)));
        }}
      />
      {birim}
    </label>
  );
}

export function Yazdir({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const kalite = useDocuments().getPrintQuality(b.belgeId);
  const sahne = useStage();
  const [hatira] = useState(hatirla);
  const [liste, setListe] = useState<YaziciAdi[] | null>(null);
  const [yazici, setYazici] = useState('');
  const [bilgi, setBilgi] = useState<Bilgi | null>(null);
  const [yaziciHatasi, setYaziciHatasi] = useState<string | null>(null);
  const [kagitId, setKagitId] = useState(0);
  const [paylar, setPaylar] = useState<Record<string, Kagit>>({});
  const [belge, setBelge] = useState<{ d: Belge; sayfalar: SayfaBilgisi[] } | null>(null);
  const [belgeHatasi, setBelgeHatasi] = useState(false);

  const [kopya, setKopya] = useState(1);
  const [harmanla, setHarmanla] = useState(true);
  const [gri, setGri] = useState(!!hatira.gri);
  const [toner, setToner] = useState(!!hatira.toner);
  const [hangi, setHangi] = useState<'hepsi' | 'bu' | 'gorunen' | 'aralik'>('hepsi');
  const [aralik, setAralik] = useState(`1-${b.toplam}`);
  const [tekCift, setTekCift] = useState<'hepsi' | 'tek' | 'cift'>('hepsi');
  const [resimOlarak, setResimOlarak] = useState(false);
  const [boyaGore, setBoyaGore] = useState(false);
  const [cift, setCift] = useState(hatira.cift ?? 1);
  const [isaretli, setIsaretli] = useState(1);
  const [o, setO] = useState(ILK);
  const [yuzNo, setYuzNo] = useState(0);
  const [durum, setDurum] = useState('');
  const degis = (d: Partial<Secim>) => setO((e) => ({ ...e, ...d }));

  useEffect(() => {
    yazicilar().then(
      (l) => {
        setListe(l);
        setYazici((l.find((y) => y.ad === hatira.yazici) ?? l[0])?.ad ?? '');
      },
      () => setListe([]),
    );
  }, []);
  useEffect(() => {
    if (!yazici) return;
    let var_ = true;
    setBilgi(null);
    setYaziciHatasi(null);
    yaziciBilgi(yazici).then(
      (y) => {
        if (!var_) return;
        const eski = hatira.kagit?.[yazici];
        setBilgi(y);
        setKagitId(([eski, y.secili.kagit].find((id) => y.kagitlar.some((k) => k.id === id)) ?? y.kagitlar[0]?.id) || 0);
        if (!y.kagitlar.length) setYaziciHatasi('Bu yazıcı kâğıt listesini vermedi. Başka bir yazıcı seç.');
      },
      (h) => var_ && setYaziciHatasi(typeof h === 'string' ? h : 'Yazıcıya ulaşılamadı.'),
    );
    return () => void (var_ = false);
  }, [yazici]);

  useEffect(() => {
    let kapandi = false;
    let d: Belge | null = null;
    motorAc(b).then(
      async (x) => {
        d = x;
        if (kapandi) return void x.close();
        const { pages } = await x.pages.list();
        if (!kapandi) setBelge({ d: x, sayfalar: pages });
      },
      () => setBelgeHatasi(true),
    );
    return () => {
      kapandi = true;
      void d?.close();
    };
  }, []);

  // Pencere açıldığı anda ekranda en çok yer kaplayan sayfa ve görünen parçası.
  const [gorunenYer] = useState(() => {
    const l = sahne.listVisiblePages().map((p) => ({ ref: p.ref, r: p.visibleRect, w: p.width, h: p.height }));
    return l.sort((x, y) => y.r.width * y.r.height - x.r.width * x.r.height)[0];
  });

  const secilen = useMemo((): { l: { bilgi: SayfaBilgisi; kesit?: Sayfa['kesit'] }[]; hata?: string } => {
    if (!belge) return { l: [] };
    try {
      if (hangi === 'gorunen') {
        const s = belge.sayfalar[b.sayfa - 1];
        const g = gorunenYer;
        const i = g ? belge.sayfalar.findIndex((x) => JSON.stringify(x.ref) === JSON.stringify(g.ref)) : -1;
        if (i < 0) return { l: [{ bilgi: s }] };
        const t = belge.sayfalar[i];
        const [x, y, w, h] = [g.r.x / t.size.width, g.r.y / t.size.height, g.r.width / t.size.width, g.r.height / t.size.height];
        const kesit: Sayfa['kesit'] = t.rotation === 90 ? [1 - y - h, x, h, w] : t.rotation === 180 ? [1 - x - w, 1 - y - h, w, h] : t.rotation === 270 ? [y, 1 - x - w, h, w] : [x, y, w, h];
        return { l: [{ bilgi: t, kesit }] };
      }
      const no = hangi === 'bu' ? [b.sayfa] : hangi === 'aralik' ? sayfaAraligi(aralik, b.toplam) : belge.sayfalar.map((_, i) => i + 1);
      const l = no.filter((n) => tekCift === 'hepsi' || (n % 2 === 1) === (tekCift === 'tek')).map((n) => ({ bilgi: belge.sayfalar[n - 1] }));
      return l.length ? { l } : { l, hata: 'Bu seçimde sayfa kalmadı.' };
    } catch (h) {
      return { l: [], hata: String(h) };
    }
  }, [belge, hangi, aralik, tekCift, b.sayfa, b.toplam]);

  const sayfalar: Sayfa[] = useMemo(
    () =>
      secilen.l.map(({ bilgi: s, kesit }, sira) => {
        const { w, h } = gorunen(s);
        return kesit ? { sira, no: s.index + 1, w: w * kesit[2], h: h * kesit[3], kesit } : { sira, no: s.index + 1, w, h };
      }),
    [secilen],
  );

  // Kâğıt ölçüleri ve kenar payları gerektikçe yazıcıdan alınır.
  const kagitNo = useCallback((s: Sayfa) => (boyaGore && o.duzen === 'boyut' && bilgi && kagitBul(bilgi, s)) || kagitId, [boyaGore, o.duzen, bilgi, kagitId]);
  const gereken = [...new Set(sayfalar.map(kagitNo))].filter((id) => id && !paylar[`${yazici}|${id}`]).join();
  useEffect(() => {
    if (!bilgi || !gereken) return;
    let var_ = true;
    yaziciPaylar(yazici, gereken.split(',').map(Number)).then(
      (l) => var_ && setPaylar((e) => ({ ...e, ...Object.fromEntries(l.map((k) => [`${yazici}|${k.id}`, k])) })),
      (h) => var_ && setYaziciHatasi(String(h)),
    );
    return () => void (var_ = false);
  }, [bilgi, gereken, yazici]);

  const kitapcik = o.duzen === 'kitapcik';
  // Posterin parçaları yan yana gelecek, arkalı önlü basılmaz.
  const ciftYuz = !!bilgi?.ciftYuz && (kitapcik ? o.yuzler === 'iki' : o.duzen !== 'poster' && cift > 1);
  const yuzler = useMemo(
    () => (bilgi && !gereken && sayfalar.length ? yerlestir(sayfalar, (s) => paylar[`${yazici}|${kagitNo(s)}`], { ...o, ciftYuz }) : []),
    [bilgi, gereken, sayfalar, paylar, yazici, kagitNo, o, ciftYuz],
  );
  const no = Math.min(yuzNo, Math.max(0, yuzler.length - 1));
  const yuz = yuzler[no];

  // Önizleme resimleri baskı kuralıyla çizilir: yazdırılmayan işaret burada da görünmez.
  const resimler = useRef(new Map<string, Promise<{ url: string; revoke: () => void }>>());
  useEffect(() => () => resimler.current.forEach((r) => void r.then((x) => x.revoke(), () => {})), []);
  const resim = useCallback(
    async (sira: number) => {
      const s = secilen.l[sira].bilgi;
      const anahtar = `${s.index}|${isaretli}`;
      const m = resimler.current;
      let r = m.get(anahtar);
      if (!r) {
        r = (async () => {
          const im = await belge!.d.page(s.ref).render.image({ usage: 'print', viewport: { kind: 'dpi', dpi: 150 }, includeAnnotations: !!isaretli, includeFormFields: true, format: 'bmp' });
          return im.objectUrl();
        })();
        m.set(anahtar, r);
        if (m.size > 48) {
          const [eski, e] = m.entries().next().value!;
          m.delete(eski);
          void e.then((x) => x.revoke(), () => {});
        }
      }
      return (await r).url;
    },
    [belge, secilen, isaretli],
  );

  const bas = async () => {
    if (!bilgi || !belge || !yuzler.length) throw secilen.hata ?? 'Yazıcı hazır değil.';
    let cikti: string | null = null;
    if (bilgi.dosyaya) {
      cikti = await ciktiYeri(`${b.ad} (baskı)`, bilgi.dosyaya);
      if (!cikti) throw 'Dosya yeri seçilmedi, yazdırılmadı.';
    }
    localStorage.setItem('pafta-yazdir', JSON.stringify({ yazici, kagit: { ...hatira.kagit, [yazici]: kagitId }, gri, toner, cift } satisfies Hatira));
    const n = secilen.l.length;
    setDurum(`${n} sayfa hazırlanıyor`);
    const pdf = await baskiPdf(belge.d, secilen.l.map((x) => x.bilgi), !!isaretli, kalite?.kind === 'images' ? kalite.dpi : null, (i) => setDurum(`${i}/${n} sayfa hazır`));
    setDurum('Yazıcıya gönderiliyor');
    await yazdir(
      {
        yazici, ad: b.ad, kopya, harmanla, gri, toner, resim: resimOlarak, cikti,
        cift: !ciftYuz ? 1 : kitapcik ? 3 : cift,
        yuzler: yuzler.map((y) => ({ kagit: y.kagit, yatay: y.yatay, yerler: y.yerler, cizgi: y.cizgi, etiket: y.etiket })),
      },
      pdf,
      (i) => setDurum(`${i}. yüz yazıcıda`),
    );
    b.bildir(cikti ? 'Dosyaya yazdırıldı' : 'Yazıcıya gönderildi');
  };

  const ozellik = async () => {
    try {
      const s = await yaziciOzellik(yazici, { kagit: kagitId, yatay: o.yon === 'yatay', cift });
      if (!s) return;
      if (bilgi!.kagitlar.some((k) => k.id === s.kagit)) setKagitId(s.kagit);
      if (s.yatay !== (o.yon === 'yatay')) degis({ yon: s.yatay ? 'yatay' : 'oto' });
      setCift(s.cift);
      setKopya(s.kopya);
      if (bilgi!.renkli) setGri(!s.renkli);
      // Kenarsız baskı gibi seçimler payları değiştirir.
      setPaylar({});
    } catch (h) {
      setYaziciHatasi(String(h));
    }
  };

  // Hazır olunca Enter yazdırsın; bu arada başka yere geçildiyse odak orada kalır.
  const hazir = yuzler.length > 0;
  useEffect(() => {
    const p = document.querySelector<HTMLElement>('.pencere.yazdir');
    if (hazir && (document.activeElement === p || document.activeElement === document.body)) p?.querySelector<HTMLElement>('.dolu')?.focus();
  }, [hazir]);

  if (!kalite) return <Pencere baslik="Yazdır" ne="Bu belgenin sahibi yazdırmaya izin vermemiş." kapat={kapat} />;
  const hata = belgeHatasi ? 'Belge baskıya açılamadı.' : (yaziciHatasi ?? (liste && !liste.length ? 'Bu bilgisayarda kurulu yazıcı yok.' : null));
  const toplamKagit = Math.ceil(yuzler.length / (ciftYuz ? 2 : 1)) * kopya;
  const s0 = yuz?.yerler[0] && sayfalar[yuz.yerler[0].sayfa];

  return (
    <Pencere sinif="yazdir" baslik="Yazdır" kapat={kapat} dugme="Yazdır" yap={bas} dur={yazdirDur} pasif={!yuzler.length || !!hata} durum={durum}>
      <div className="yz-ust">
        <label className="alan">
          <span>Yazıcı</span>
          <select value={yazici} onChange={(e) => setYazici(e.target.value)}>
            {liste?.map((y) => (
              <option key={y.ad}>{y.ad}</option>
            ))}
          </select>
        </label>
        <button type="button" className="cizgili" disabled={!bilgi} onClick={ozellik} title="Yazıcının kendi ayar penceresi">
          Özellikler
        </button>
        <Alan ad="Kâğıt">
          <select value={kagitId} disabled={!bilgi} onChange={(e) => setKagitId(+e.target.value)}>
            {bilgi?.kagitlar.map((k) => (
              <option key={k.id} value={k.id}>
                {k.ad}
              </option>
            ))}
          </select>
        </Alan>
      </div>
      <div className="yz-satir">
        <Sayi ad="Kopya" deger={kopya} sec={(n) => setKopya(Math.round(n))} az={1} cok={999} />
        {kopya > 1 && <Onay ad="Takım takım" ne="Önce ilk kopyanın bütün sayfaları, sonra ikincinin." deger={harmanla} sec={setHarmanla} />}
        <Onay ad="Gri tonlama" ne={bilgi && !bilgi.renkli ? 'Bu yazıcı zaten siyah beyaz basar.' : 'Renkler griye çevrilir.'} deger={gri || (!!bilgi && !bilgi.renkli)} pasif={!!bilgi && !bilgi.renkli} sec={setGri} />
        <Onay ad="Toner tasarrufu" ne="Her şey daha açık basılır." deger={toner} sec={setToner} />
      </div>

      <div className="yz-govde">
        <div className="yz-ayar">
          <Bolum ad="Yazdırılacak sayfalar">
            <Secenek ad="Sayfalar" deger={hangi} sec={setHangi} secenekler={[['hepsi', 'Tümü'], ['bu', 'Bu sayfa'], ['gorunen', 'Görünen yer'], ['aralik', 'Seçtiklerim']]} />
            {hangi === 'aralik' && <input className="kutu" aria-label="Sayfa aralığı" autoFocus value={aralik} onFocus={(e) => e.target.select()} onChange={(e) => setAralik(e.target.value)} placeholder="1-3, 7" />}
            {secilen.hata && <p className="hata" role="alert">{secilen.hata}</p>}
            <div className="yz-satir">
              {(hangi === 'hepsi' || hangi === 'aralik') && (
                <select className="kutu" aria-label="Tek ve çift sayfalar" value={tekCift} onChange={(e) => setTekCift(e.target.value as typeof tekCift)}>
                  <option value="hepsi">Tek ve çift sayfalar</option>
                  <option value="tek">Yalnız tek sayfalar</option>
                  <option value="cift">Yalnız çift sayfalar</option>
                </select>
              )}
              <Onay ad="Sondan başla" ne="Son sayfa önce basılır." deger={o.ters} sec={(ters) => degis({ ters })} />
            </div>
          </Bolum>

          <Bolum ad="Boyut ve yerleşim">
            <Secenek ad="Yerleşim" deger={o.duzen} sec={(duzen) => degis({ duzen })} secenekler={[['boyut', 'Boyut'], ['poster', 'Poster'], ['coklu', 'Çoklu'], ['kitapcik', 'Kitapçık']]} />
            {o.duzen === 'boyut' && (
              <>
                <Secenek ad="Ölçek" deger={o.boyut} sec={(boyut) => degis({ boyut })} secenekler={[['sigdir', 'Sığdır'], ['gercek', 'Gerçek'], ['daralt', 'Büyükse daralt'], ['ozel', 'Özel']]} />
                <div className="yz-satir">
                  {o.boyut === 'ozel' && <Sayi ad="Ölçek" deger={o.olcek} sec={(olcek) => degis({ olcek })} az={1} cok={1000} birim="%" />}
                  <Onay ad="Kâğıdı sayfa boyuna göre seç" ne="Her sayfa, yazıcıda varsa kendi boyundaki kâğıda basılır." deger={boyaGore} sec={setBoyaGore} />
                </div>
              </>
            )}
            {o.duzen === 'poster' && (
              <div className="yz-satir">
                <Sayi ad="Ölçek" deger={o.posterOlcek} sec={(posterOlcek) => degis({ posterOlcek })} az={10} cok={1000} birim="%" />
                <Sayi ad="Örtüşme" deger={o.ortusme} sec={(ortusme) => degis({ ortusme })} az={0} cok={50} birim="mm" />
                <Onay ad="Kesim izi" deger={o.kesimIzi} sec={(kesimIzi) => degis({ kesimIzi })} />
                <Onay ad="Etiket" ne="Kenara sayfa, satır ve sütun numarası yazar." deger={o.etiket} sec={(etiket) => degis({ etiket })} />
              </div>
            )}
            {o.duzen === 'coklu' && (
              <>
                <Secenek ad="Kâğıt başına sayfa" deger={o.coklu} sec={(coklu) => degis({ coklu })} secenekler={COKLU.map((n) => [n, String(n)])} />
                <div className="yz-satir">
                  <select className="kutu" aria-label="Sayfa sırası" value={o.sira} onChange={(e) => degis({ sira: e.target.value as Secim['sira'] })}>
                    <option value="yatay">Soldan sağa</option>
                    <option value="yatay-ters">Sağdan sola</option>
                    <option value="dikey">Yukarıdan aşağı</option>
                    <option value="dikey-ters">Yukarıdan aşağı, sağdan</option>
                  </select>
                  <Onay ad="Sayfa çerçevesi" deger={o.cerceve} sec={(cerceve) => degis({ cerceve })} />
                </div>
              </>
            )}
            {kitapcik && (
              <div className="yz-satir">
                <select className="kutu" aria-label="Basılacak yüzler" value={o.yuzler} onChange={(e) => degis({ yuzler: e.target.value as Secim['yuzler'] })}>
                  <option value="iki">İki yüz</option>
                  <option value="on">Yalnız ön yüzler</option>
                  <option value="arka">Yalnız arka yüzler</option>
                </select>
                <select className="kutu" aria-label="Cilt" value={o.cilt} onChange={(e) => degis({ cilt: e.target.value as Secim['cilt'] })}>
                  <option value="sol">Cilt solda</option>
                  <option value="sag">Cilt sağda</option>
                </select>
              </div>
            )}
          </Bolum>

          {!kitapcik && (
            <Bolum ad="Yönlendirme">
              <Secenek ad="Yön" deger={o.yon} sec={(yon) => degis({ yon })} secenekler={[['oto', 'Otomatik'], ['dikey', 'Dikey'], ['yatay', 'Yatay']]} />
              {o.duzen !== 'poster' && <div className="yz-satir">
                <Onay ad="Kâğıdın iki yüzüne" ne={bilgi && !bilgi.ciftYuz ? 'Bu yazıcı iki yüze basamıyor. Önce tek, sonra çift sayfaları basabilirsin.' : undefined} deger={ciftYuz} pasif={!bilgi?.ciftYuz} sec={(d) => setCift(d ? 2 : 1)} />
                {ciftYuz && (
                  <select className="kutu" aria-label="Çevirme kenarı" value={cift} onChange={(e) => setCift(+e.target.value)}>
                    <option value={2}>Uzun kenardan çevir</option>
                    <option value={3}>Kısa kenardan çevir</option>
                  </select>
                )}
              </div>}
            </Bolum>
          )}

          <Bolum ad="Açıklamalar ve formlar">
            <Secenek ad="İşaretler" deger={isaretli} sec={setIsaretli} secenekler={[[1, 'Belge ve işaretler'], [0, 'Yalnız belge']]} />
            <Onay ad="Resim olarak yazdır" ne="Baskıda eksik ya da bozuk çıkan sayfa olursa dene. Yazılar biraz yumuşar." deger={resimOlarak} sec={setResimOlarak} />
          </Bolum>
        </div>

        <div className="yz-onizleme">
          <p>
            <span>{s0 ? `Belge ${mm(s0.w)} × ${mm(s0.h)} mm` : ' '}</span>
            <span>{yuz ? `Kâğıt ${mm(yuz.w)} × ${mm(yuz.h)} mm` : ' '}</span>
          </p>
          <div className="yz-masa">{yuz && <Onizleme key={no} yuz={yuz} resim={resim} gri={gri || !bilgi?.renkli} toner={toner} />}</div>
          <div className="yz-gez">
            <button type="button" className="ikon" disabled={no <= 0} onClick={() => setYuzNo(no - 1)} aria-label="Önceki yüz">
              <Simge ad="geri" boy={16} />
            </button>
            <input type="range" aria-label="Önizlenen yüz" min={0} max={Math.max(0, yuzler.length - 1)} value={no} disabled={yuzler.length < 2} onChange={(e) => setYuzNo(+e.target.value)} />
            <button type="button" className="ikon ileri" disabled={no >= yuzler.length - 1} onClick={() => setYuzNo(no + 1)} aria-label="Sonraki yüz">
              <Simge ad="geri" boy={16} />
            </button>
          </div>
          <p>
            <span>{yuz ? `${no + 1} / ${yuzler.length}` : ' '}</span>
            <span>{yuz ? `%${Math.round(yuz.olcek * 100)}` : ' '}</span>
            <span>{yuz ? `${toplamKagit} kâğıt` : ' '}</span>
          </p>
          {yuz?.kesildi && <p className="hata">Sayfa kâğıttan büyük, kenarları kesilecek.</p>}
        </div>
      </div>
      {hata && <p className="hata" role="alert">{hata}</p>}
    </Pencere>
  );
}
