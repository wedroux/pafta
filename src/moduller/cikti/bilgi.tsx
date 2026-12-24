import { PDFDict, PDFName, PDFRef } from '@cantoo/pdf-lib';
import { useEffect, useState } from 'react';
import { useBaglam } from '../../modul';
import { pdfLibAc, pdfLibYaz } from '../../ortak/pdflib';
import { Alan, Pencere } from '../../ortak/Pencere';
import { kisitDenetle } from '../koruma/belge';

type Doc = Awaited<ReturnType<typeof pdfLibAc>>;
const ALANLAR = [
  ['baslik', 'Başlık', 'Title'],
  ['yazar', 'Yazar', 'Author'],
  ['konu', 'Konu', 'Subject'],
  ['anahtar', 'Anahtar sözcükler', 'Keywords'],
] as const;
type Bilgi = Record<(typeof ALANLAR)[number][0], string>;

/** Bozuk yazılmış bir tarih ya da ad bütün pencereyi düşürmesin. */
const dene = <T,>(f: () => T) => {
  try {
    return f();
  } catch {
    return undefined;
  }
};
const oku = (d: Doc): Bilgi => ({
  baslik: dene(() => d.getTitle()) ?? '',
  yazar: dene(() => d.getAuthor()) ?? '',
  konu: dene(() => d.getSubject()) ?? '',
  anahtar: dene(() => d.getKeywords()) ?? '',
});
const iz = (d: Doc) => {
  const gun = (t?: Date) => (t && !Number.isNaN(+t) ? t.toLocaleDateString('tr') : '');
  const [a, c] = [gun(dene(() => d.getCreationDate())), gun(dene(() => d.getModificationDate()))];
  const program = [...new Set([dene(() => d.getCreator()), dene(() => d.getProducer())].filter(Boolean))].join(', ');
  return [program && `Program: ${program}`, a && `Oluşturma: ${a}`, c && `Değiştirme: ${c}`].filter(Boolean).join(' · ');
};

/** Aynı bilgi bir de XMP akışında durur ve çoğu program önce onu gösterir. Akış silinir ki eski ad dosyada kalmasın. */
function yaz(d: Doc, b: Bilgi, izler: boolean) {
  const { context, catalog } = d;
  const xmp = catalog.get(PDFName.of('Metadata'));
  catalog.delete(PDFName.of('Metadata'));
  if (xmp instanceof PDFRef) context.delete(xmp);
  if (izler) {
    const eski = context.trailerInfo.Info;
    if (eski instanceof PDFRef) context.delete(eski);
    context.trailerInfo.Info = undefined;
  }
  if (b.baslik) d.setTitle(b.baslik);
  if (b.yazar) d.setAuthor(b.yazar);
  if (b.konu) d.setSubject(b.konu);
  if (b.anahtar) d.setKeywords([b.anahtar]);
  const info = context.lookup(context.trailerInfo.Info);
  if (info instanceof PDFDict) for (const [k, , ad] of ALANLAR) if (!b[k]) info.delete(PDFName.of(ad));
}

export function BelgeBilgisi({ kapat }: { kapat: () => void }) {
  const b = useBaglam();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [bilgi, setBilgi] = useState<Bilgi | null>(null);
  const [izler, setIzler] = useState(false);
  const [engel, setEngel] = useState<string | null>(null);
  useEffect(() => {
    void (async () => {
      try {
        await kisitDenetle(b);
        const d = await pdfLibAc(b);
        setDoc(d);
        setBilgi(oku(d));
      } catch (h) {
        console.warn(h);
        setEngel(typeof h === 'string' ? h : 'Belge bilgisi okunamadı.');
      }
    })();
  }, []);
  const izYazisi = doc && iz(doc);
  const bos = bilgi && Object.values(bilgi).every((x) => !x);
  return (
    <Pencere
      baslik="Belge bilgisi"
      ne="Sonuç yeni belge olarak açılır, özgün dosya olduğu gibi kalır."
      dugme="Değiştir"
      kapat={kapat}
      pasif={!bilgi}
      yap={async () => {
        const temiz = Object.fromEntries(Object.entries(bilgi!).map(([k, v]) => [k, v.trim()])) as Bilgi;
        yaz(doc!, temiz, izler);
        b.yeniBelge(b.ad, await pdfLibYaz(doc!, b.dosya.sifre), b.dosya.sifre);
        b.bildir('Belge bilgisi değişti. Yeni belgeyi kaydet.');
      }}
    >
      {bilgi &&
        ALANLAR.map(([k, ad], i) => (
          <Alan key={k} ad={ad}>
            <input autoFocus={!i} value={bilgi[k]} onChange={(e) => setBilgi({ ...bilgi, [k]: e.target.value })} />
          </Alan>
        ))}
      {izYazisi && (
        <label className="bilgi-iz">
          <input type="checkbox" checked={izler} onChange={(e) => setIzler(e.target.checked)} />
          <span>
            Program adını ve tarihleri de sil
            <small>{izYazisi}</small>
          </span>
        </label>
      )}
      {bilgi && !bos && (
        <button type="button" className="baglanti bilgi-bosalt" onClick={() => setBilgi({ baslik: '', yazar: '', konu: '', anahtar: '' })}>
          Bütün alanları boşalt
        </button>
      )}
      {engel ? (
        <p className="hata" role="alert">
          {engel}
        </p>
      ) : (
        !bilgi && <p role="status">Okunuyor…</p>
      )}
    </Pencere>
  );
}
