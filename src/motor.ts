import { localEngine } from '@embedpdf/engine';
import { stagePlugin } from '@embedpdf/react/stage';
import { renderPlugin } from '@embedpdf/react/render';
import { interactionPlugin } from '@embedpdf/react/interaction';
import { selectionPlugin } from '@embedpdf/react/selection';
import { searchPlugin } from '@embedpdf/react/search';
import { formPlugin } from '@embedpdf/react/form';
import { linkPlugin } from '@embedpdf/react/link';
import { outlinePlugin } from '@embedpdf/react/outline';
import { historyPlugin } from '@embedpdf/react/history';
import { moduller } from './moduller';

// Liberation Sans: formların Helvetica'sında olmayan ş, ğ, ı, İ harflerini tamamlar.
export const motor = localEngine({
  fallbackFonts: [
    { key: 'liberation', familyName: 'Liberation Sans', url: '/yazi/LiberationSans-Regular.ttf' },
    { key: 'liberation-kalin', familyName: 'Liberation Sans', weight: 700, url: '/yazi/LiberationSans-Bold.ttf' },
  ],
});

export const YAKIN = { min: 0.1, max: 10 };

export const eklentiler = [
  stagePlugin({ zoom: { mode: 'automatic' }, minZoom: YAKIN.min, maxZoom: YAKIN.max }),
  renderPlugin(),
  interactionPlugin(),
  selectionPlugin(),
  searchPlugin(),
  ...moduller.flatMap((m) => m.eklentiler ?? []),
  formPlugin(),
  linkPlugin(),
  outlinePlugin(),
  historyPlugin(),
];
