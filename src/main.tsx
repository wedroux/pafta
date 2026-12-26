import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { isTauri, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { DocumentGate, Viewer, useDocuments, useDocumentsState } from '@embedpdf/react/runtime';
import { Acilis } from './Acilis';
import { Bekle, Belge } from './Okuma';
import { eklentiler, motor } from './motor';
import { dosyaSec, kaydet, kayitYeri, yoldan, type Dosya } from './dosya';
import { Simge } from './Simge';
import './stil.css';

const kisa = (ad = '') => ad.replace(/\.pdf$/i, '');

/** Yazılmakta olan not ve form alanı, odak çıkınca belgeye işlenir; kaydetmeden ve kapatmadan önce çağrılır. */
async function yazilaniIsle() {
  (document.activeElement as HTMLElement | null)?.blur();
  await new Promise((r) => setTimeout(r, 80));
}

function Kabuk() {
  const belgeler = useDocuments();
  const { documents, activeId } = useDocumentsState();
  /** Motor, belge yüklenince geçici sekme kimliğini bizim verdiğimiz kimlikle değiştirir; ikisi de aynı dosyayı gösterir. */
  const dosyalar = useRef(new Map<string, Dosya>()).current;
  const unut = (d?: Dosya) => dosyalar.forEach((x, k) => x === d && dosyalar.delete(k));
  const [evde, setEvde] = useState(true);
  const [bildirim, setBildirim] = useState<string | null>(null);
  const [kaydedilen, setKaydedilen] = useState<string | null>(null);
  /** Kaydedilmemiş belgeyi kapatma sorusu; `pencere` ise ardından uygulama kapanır. */
  const [soru, setSoru] = useState<{ idler: string[]; pencere: boolean } | null>(null);
  const dosya = activeId ? dosyalar.get(activeId) : undefined;
  /** Motor, içeriği okununca belgeyi kayıtlı sayar. Diske gerçekten yazılana kadar değişiklik burada tutulur. */
  const [kirli, setKirli] = useState<ReadonlySet<string>>(new Set());
  const kirliRef = useRef(kirli);
  kirliRef.current = kirli;
  const kirlet = useCallback((id: string, evet: boolean) => {
    setKirli((k) => {
      if (k.has(id) === evet) return k;
      const y = new Set(k);
      if (evet) y.add(id);
      else y.delete(id);
      return y;
    });
  }, []);
  const degisti = useCallback(
    (b?: { id: string; hasUnsavedChanges: boolean }) => !!b && (b.hasUnsavedChanges || kirliRef.current.has(b.id) || !!dosyalar.get(b.id)?.yeni),
    [dosyalar],
  );

  const ac = useCallback(
    (d: Dosya | null) => {
      if (!d) return;
      const acik = d.yol && belgeler.list().find((b) => dosyalar.get(b.id)?.yol?.toLowerCase() === d.yol!.toLowerCase())?.id;
      if (acik) {
        dosyalar.get(acik)!.sonra = d.sonra;
        belgeler.setActive(acik);
      } else {
        const kimlik = crypto.randomUUID();
        const source = async () => {
          performance.mark('pafta-ac');
          const bytes = await d.veri();
          performance.mark('pafta-okundu');
          return { kind: 'bytes' as const, id: kimlik, bytes };
        };
        dosyalar.set(kimlik, d);
        const [gecici] = belgeler.openAll([{ name: d.ad, source, active: true }]);
        dosyalar.set(gecici, d);
      }
      setEvde(false);
    },
    [belgeler, dosyalar],
  );
  const sec = useCallback(async () => ac(await dosyaSec()), [ac]);

  const birak = useCallback(
    async (idler: string[]) => {
      for (const id of idler) {
        const d = dosyalar.get(id);
        await belgeler.close(id).catch(() => {});
        unut(d);
        kirlet(id, false);
      }
      if (dosyalar.size === 0) setEvde(true);
    },
    [belgeler, dosyalar, kirlet],
  );
  const kapat = useCallback(
    async (id: string) => {
      await yazilaniIsle();
      const b = belgeler.list().find((x) => x.id === id);
      if (degisti(b)) setSoru({ idler: [id], pencere: false });
      else void birak([id]);
    },
    [belgeler, birak, degisti],
  );

  const yaz = useCallback(
    async (id: string, farkli = false) => {
      const eski = dosyalar.get(id);
      if (!eski) return false;
      await yazilaniIsle();
      if (!farkli && !degisti(belgeler.list().find((x) => x.id === id))) return true;
      let d = eski;
      if (isTauri() && (farkli || !eski.yol)) {
        const yol = await kayitYeri(eski.ad);
        if (!yol) return false;
        d = { ...yoldan(yol), sifre: eski.sifre };
      }
      setKaydedilen(id);
      try {
        if (belgeler.list().find((x) => x.id === id)?.hasUnsavedChanges) kirlet(id, true);
        const veri = await belgeler.download(id);
        // Diske dokunmadan önce üretilen dosyayı yeniden açıp sayfalarını say.
        const deneme = await motor.open({ kind: 'bytes', bytes: veri.slice() }, d.sifre ? { password: d.sifre } : undefined).catch(() => null);
        const sayfa = (await deneme?.pages.list().catch(() => null))?.pageCount;
        await deneme?.close();
        const beklenen = belgeler.list().find((x) => x.id === id)?.pageCount;
        if (sayfa !== beklenen) throw 'Üretilen dosya doğrulanamadı, kaydedilmedi. Özgün dosya duruyor.';
        const yazilan = { ...(await kaydet(d, veri)), sifre: d.sifre, yeni: false };
        const ayni = yazilan.yol === d.yol;
        unut(eski);
        dosyalar.set(id, yazilan);
        kirlet(id, false);
        setBildirim(ayni ? 'Kaydedildi' : `Dosya bu arada başka programda değişmiş. İşaretlerin yanına, ${kisa(yazilan.ad)} adıyla kaydedildi.`);
        return true;
      } catch (h) {
        setBildirim(typeof h === 'string' ? h : 'Kaydedilemedi. Özgün dosya duruyor.');
        return false;
      } finally {
        setKaydedilen(null);
      }
    },
    [belgeler, dosyalar, degisti, kirlet],
  );

  const baglam = useMemo(
    () => ({
      bildir: setBildirim,
      veri: async () => {
        await yazilaniIsle();
        const id = belgeler.list().find((b) => b.id === activeId)!.id;
        if (belgeler.list().find((b) => b.id === id)!.hasUnsavedChanges) kirlet(id, true);
        return belgeler.download(id);
      },
      yeniBelge: (ad: string, veri: Uint8Array, sifre?: string) =>
        ac({ ad: `${kisa(ad)}.pdf`, yeni: true, sifre, veri: async () => veri.slice().buffer as ArrayBuffer }),
    }),
    [belgeler, activeId, kirlet, ac],
  );

  useEffect(() => {
    if (!isTauri()) {
      const p = import.meta.env.DEV && new URLSearchParams(location.search).get('dosya');
      if (p) p.split(',').forEach((x) => ac(yoldan(`/test/pdf/${x}`)));
      return;
    }
    invoke<string | null>('bekleyen_dosya').then((y) => y && ac(yoldan(y)));
    const pencere = getCurrentWindow();
    const birakilacak = [
      listen<string>('dosya-ac', (e) => ac(yoldan(e.payload))),
      listen<{ paths: string[] }>('tauri://drag-drop', (e) => {
        e.payload.paths.filter((x) => /\.pdf$/i.test(x)).forEach((x) => ac(yoldan(x)));
      }),
      pencere.onCloseRequested(async (e) => {
        await yazilaniIsle();
        const idler = belgeler.list().filter(degisti).map((b) => b.id);
        if (!idler.length) return;
        e.preventDefault();
        setSoru({ idler, pencere: true });
      }),
    ];
    return () => birakilacak.forEach((b) => b.then((f) => f()));
  }, [ac, belgeler, degisti]);

  useEffect(() => {
    const ad = !evde && dosya ? `${kisa(dosya.ad)} · Pafta PDF` : 'Pafta PDF';
    document.title = ad;
    if (isTauri()) void getCurrentWindow().setTitle(ad);
  }, [evde, dosya]);

  useEffect(() => {
    if (!bildirim) return;
    const z = setTimeout(() => setBildirim(null), 5000);
    return () => clearTimeout(z);
  }, [bildirim]);

  useEffect(() => {
    const t = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return;
      const k = e.key.toLowerCase();
      if (k === 'o') return e.preventDefault(), void sec();
      if (k === 'w' && activeId && !evde) return e.preventDefault(), kapat(activeId);
      if (k === 'tab' && documents.length) {
        e.preventDefault();
        const i = documents.findIndex((d) => d.id === activeId);
        belgeler.setActive(documents[(i + (e.shiftKey ? -1 : 1) + documents.length) % documents.length].id);
        setEvde(false);
      }
    };
    addEventListener('keydown', t);
    return () => removeEventListener('keydown', t);
  }, [sec, kapat, activeId, evde, documents, belgeler]);

  const cevapla = async (kaydetsin: boolean) => {
    const { idler, pencere } = soru!;
    setSoru(null);
    if (kaydetsin) for (const id of idler) if (!(await yaz(id))) return;
    if (pencere) return void getCurrentWindow().destroy();
    await birak(idler);
  };

  return (
    <div className="kabuk">
      {documents.length > 0 && (
        <div className="sekmeler" role="tablist" aria-label="Açık belgeler">
          <button className="ikon" aria-label="Açılış" title="Açılış" aria-pressed={evde} onClick={() => setEvde(true)}>
            <Simge ad="ev" boy={18} />
          </button>
          {documents.map((d) => (
            <div key={d.id} className="sekme" data-secili={!evde && d.id === activeId}>
              <button
                role="tab"
                aria-selected={!evde && d.id === activeId}
                title={dosyalar.get(d.id)?.yol ?? d.name}
                onClick={() => (belgeler.setActive(d.id), setEvde(false))}
                onAuxClick={(e) => e.button === 1 && kapat(d.id)}
              >
                {degisti(d) && <i title="Kaydedilmedi" />}
                {kisa(dosyalar.get(d.id)?.ad ?? d.name)}
              </button>
              <button className="kapa" aria-label={`${kisa(d.name)} belgesini kapat`} title="Kapat (Ctrl W)" onClick={() => kapat(d.id)}>
                <Simge ad="kapa" boy={14} />
              </button>
            </div>
          ))}
          <button className="ikon" aria-label="PDF aç" title="PDF aç (Ctrl O)" onClick={sec}>
            <Simge ad="arti" boy={18} />
          </button>
        </div>
      )}

      {evde || !activeId || !dosya ? (
        <Acilis ac={ac} />
      ) : (
        <DocumentGate fallback={<Bekle key={activeId} dosya={dosya} kapat={() => kapat(activeId)} />}>
          <Belge key={activeId} dosya={dosya} kaydediyor={kaydedilen === activeId} kaydedildi={!degisti(documents.find((d) => d.id === activeId))} yaz={() => void yaz(activeId)} farkliYaz={() => void yaz(activeId, true)} baglam={baglam} sec={sec} kapat={() => kapat(activeId)} />
        </DocumentGate>
      )}

      <div className="bildirim" role="status">
        {bildirim}
      </div>

      {soru && (
        <div className="perde" onKeyDown={(e) => e.key === 'Escape' && setSoru(null)}>
          <div role="alertdialog" aria-modal="true" aria-label="Kaydedilmemiş işaretler">
            <strong>
              {soru.idler.length > 1 ? `${soru.idler.length} belgede kaydedilmemiş işaretlerin var` : `${kisa(dosyalar.get(soru.idler[0])?.ad)} kaydedilmedi`}
            </strong>
            <div>
              <button className="yazi" onClick={() => cevapla(false)}>
                Kaydetmeden kapat
              </button>
              <button className="yazi" onClick={() => setSoru(null)}>
                Vazgeç
              </button>
              <button className="dolu" autoFocus onClick={() => cevapla(true)}>
                Kaydet ve kapat
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

createRoot(document.getElementById('kok')!).render(
  <Viewer engine={motor} plugins={eklentiler}>
    <Kabuk />
  </Viewer>,
);
