import { useAnnotation, useAnnotationEvent } from '@embedpdf/react/annotation';
import { useForm } from '@embedpdf/react/form';
import { stampPlugin, useStamp, useStampState } from '@embedpdf/react/stamp';
import { dosyalarSec } from '../../dosya';
import type { Arac, Modul } from '../../modul';
import { DamgaPenceresi } from './Damga';
import { FORM_YOK, formuDuzle, TemizlePenceresi } from './Form';
import { ImzaPenceresi } from './Imza';
import { useKoy } from './koy';
import { resimAc, sigdir } from './resim';
import './stil.css';

const useAraclar = (): Arac[] => {
  const koy = useKoy();
  const form = useForm();
  const resimEkle = async () => {
    const [d] = await dosyalarSec('resim', false);
    if (!d) return;
    const ham = await d.veri();
    const png = /\.png$/i.test(d.ad);
    const c = await resimAc(new Blob([ham]), 2000);
    // Yeniden çizmek fotoğrafın dönüş bilgisini işler ve dev resimleri küçültür.
    const blob = await new Promise<Blob>((coz) => c.toBlob((b) => coz(b!), png ? 'image/png' : 'image/jpeg', 0.92));
    await koy(`resim:${d.ad}:${ham.byteLength}:${Date.now()}`, new Uint8Array(await blob.arrayBuffer()), sigdir(c.width * 0.75, c.height * 0.75, 300, 300));
  };
  const grup = 'İmzala ve doldur';
  return [
    { id: 'imzala', ad: 'İmzala', ne: 'Çiz, yaz ya da fotoğraftan al; tıkladığın yere konur.', es: 'imza paraf', tus: 'İ', grup, Pencere: ImzaPenceresi },
    { id: 'damga', ad: 'Damga', ne: 'Onaylandı, Taslak ya da kendi yazın.', es: 'kaşe mühür tarih', tus: 'D', grup, Pencere: DamgaPenceresi },
    { id: 'resim-ekle', ad: 'Resim ekle', ne: 'PNG ya da JPG, tıkladığın yere.', es: 'görsel fotoğraf logo', grup, yap: resimEkle },
    { id: 'form-temizle', ad: 'Formu temizle', es: 'sıfırla alanlar', grup, Pencere: TemizlePenceresi },
    {
      id: 'form-duzle',
      ad: 'Formu düz sayfaya çevir',
      ne: 'Yeni belge: değerler sayfaya işlenir, alanlar değiştirilemez.',
      es: 'düzleştir flatten',
      grup,
      yap: (b) => (form.list().length ? formuDuzle(b) : b.bildir(FORM_YOK)),
    },
  ];
};

/** Konan şey bir kez konur, seçili gelir ki hemen taşınıp boyutlanabilsin. */
function Sabit() {
  const damga = useStamp();
  const isaret = useAnnotation();
  const elde = useStampState((s) => s.armedAsset);
  useAnnotationEvent(
    (a) => a.onCreated,
    ({ annotation }) => {
      if (annotation.subtype !== 'stamp' || !damga.getArmedAsset()) return;
      damga.disarm();
      isaret.selection.select([annotation.ref]);
    },
  );
  return elde ? (
    <p className="koyma" role="status">
      Koymak için sayfaya tıkla. Vazgeçmek için Esc.
    </p>
  ) : null;
}

export const imza: Modul = { useAraclar, Sabit, eklentiler: [stampPlugin()] };
