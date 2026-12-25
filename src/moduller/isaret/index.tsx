import { AnnotationLayer, annotationPlugin } from '@embedpdf/react/annotation';
import type { Arac, Modul } from '../../modul';
import { SEKIL, TEMEL, useAracSec } from './araclar';
import { RENKLER } from './ayar';
import { KutuSigdir, Ustluk } from './Balon';
import { Icindekiler, useYerImiEkle } from './Icindekiler';
import { yardimPlugin } from './motor';
import { IsaretPaneli } from './Panel';
import { Gom, HepsiniVurgula } from './Pencereler';
import './stil.css';

export { CubukDugmeleri } from './Cubuk';

const useAraclar = (): Arac[] => {
  const sec = useAracSec();
  const yerImi = useYerImiEkle();
  return [
    ...[...TEMEL, ...SEKIL].map(({ simge, ...a }): Arac => ({ ...a, grup: 'İşaretle', yerinde: true, yap: () => sec(a.id) })),
    { id: 'hepsini-vurgula', ad: 'Bir sözcüğü her yerde vurgula', es: 'bul tümü', grup: 'İşaretle', Pencere: HepsiniVurgula },
    { id: 'yer-imi', ad: 'Yer imi ekle', ne: 'Bu sayfayı içindekilere ekler.', tus: 'B', es: 'içindekiler bookmark', grup: 'İşaretle', yap: yerImi },
    { id: 'gom', ad: 'İşaretleri sayfaya göm', ne: 'Düzenlenemeyen yeni bir kopya.', es: 'düzleştir flatten', grup: 'İşaretle', Pencere: Gom },
  ];
};

const [kirmizi, mavi] = RENKLER.cizgi.map((r) => r.renk);
const cizim = { color: kirmizi, strokeWidth: 2 };

export const isaret: Modul = {
  useAraclar,
  Katman: AnnotationLayer,
  Ustluk,
  Sabit: KutuSigdir,
  paneller: [
    { id: 'icindekiler', ad: 'İçindekiler', simge: 'liste', Bilesen: Icindekiler },
    { id: 'isaretler', ad: 'İşaretler', simge: 'not', Bilesen: IsaretPaneli },
  ],
  eklentiler: [
    yardimPlugin,
    annotationPlugin({
      afterCreate: { select: false, tool: 'stay' },
      tools: [
        { id: 'highlight', defaults: { color: RENKLER.highlight[0].renk, opacity: 0.45 } },
        { id: 'underline', defaults: { color: kirmizi } },
        { id: 'strikeout', defaults: { color: kirmizi } },
        { id: 'squiggly', defaults: { color: kirmizi } },
        // 0: çizgi beklemeden belgeye işlenir; çizer çizmez kaydedince son çizgi kaybolmaz.
        { id: 'ink', defaults: { color: mavi, strokeWidth: 2 }, ink: { groupStrokesMs: 0 } },
        { id: 'note', defaults: { color: '#ffd54a' }, afterCreate: { select: true, tool: 'default' } },
        {
          id: 'free-text',
          defaults: { strokeWidth: 0, color: kirmizi, fontColor: kirmizi, fontSize: 14 },
          afterCreate: { select: true, tool: 'default', editText: true },
        },
        { id: 'line', defaults: cizim },
        { id: 'arrow', extends: 'line', defaults: { lineEndings: { start: 'none', end: 'open-arrow' } } },
        { id: 'square', defaults: cizim },
        { id: 'circle', defaults: cizim },
        // Aynı köşelerden ikinci bir ölçü alınabilsin: tıklama altta kalan ölçüyü seçmez.
        { id: 'distance', enables: ['annotation-draw'], defaults: { color: kirmizi, interiorColor: kirmizi } },
        { id: 'perimeter', enables: ['annotation-draw'], defaults: { color: kirmizi } },
        { id: 'area', enables: ['annotation-draw'], defaults: { color: kirmizi } },
        { id: 'calibrate', defaults: { color: mavi, strokeWidth: 2 } },
      ],
    }),
  ],
};
