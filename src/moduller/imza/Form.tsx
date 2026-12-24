import { kisitDenetle } from '../koruma/belge';
import { useForm } from '@embedpdf/react/form';
import { Pencere } from '../../ortak/Pencere';
import type { Baglam } from '../../modul';

export const FORM_YOK = 'Bu belgede form yok.';

export function TemizlePenceresi({ kapat }: { kapat: () => void }) {
  const form = useForm();
  const var_ = form.list().length > 0;
  return (
    <Pencere
      baslik="Formu temizle"
      ne={var_ ? 'Bütün alanlar belgenin ilk hâline döner.' : FORM_YOK}
      kapat={kapat}
      dugme="Alanları temizle"
      yap={var_ ? async () => void (await form.reset()) : undefined}
    />
  );
}

/** Değerler sayfaya işlenir, alanlar kalkar; diğer işaretler olduğu gibi kalır. */
export async function formuDuzle(b: Baglam) {
  const { pdfLibAc, pdfLibYaz, yaziGom } = await import('../../ortak/pdflib');
  const { AnnotationFlags } = await import('@cantoo/pdf-lib');
  await kisitDenetle(b);
  const doc = await pdfLibAc(b);
  const form = doc.getForm();
  // Görünümü hiç çizilmemiş alanların değeri de kaybolmasın.
  if (form.getFields().some((a) => a.needsAppearancesUpdate())) form.updateFieldAppearances(await yaziGom(doc));
  const bos = doc.context.register(doc.context.formXObject([]));
  for (const alan of form.getFields())
    for (const w of alan.acroField.getWidgets())
      if (w.hasFlag(AnnotationFlags.Hidden) || w.hasFlag(AnnotationFlags.NoView)) w.setNormalAppearance(bos);
  form.flatten({ updateFieldAppearances: false });
  b.yeniBelge(`${b.ad} (düz)`, await pdfLibYaz(doc, b.dosya.sifre), b.dosya.sifre);
}
