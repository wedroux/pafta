import { useCallback } from 'react';
import { useCapability } from '@embedpdf/react/runtime';
import { useInteraction, useInteractionState } from '@embedpdf/react/interaction';
import { useSelectionState } from '@embedpdf/react/selection';
import { useAnnotation } from '@embedpdf/react/annotation';
import type { Ad } from './Simge';
import { uygula } from './ayar';
import { Yardim } from './motor';

type IsaretAraci = { id: string; ad: string; simge: Ad; tus?: string; es?: string; ne?: string };

/** Çubukta hep duranlar. */
export const TEMEL: IsaretAraci[] = [
  { id: 'highlight', ad: 'Vurgula', tus: 'V', simge: 'vurgu' },
  { id: 'underline', ad: 'Altını çiz', tus: 'A', simge: 'altcizgi' },
  { id: 'note', ad: 'Not', tus: 'N', simge: 'not' },
  { id: 'ink', ad: 'Kalem', tus: 'K', simge: 'kalem' },
];
/** Çubuktaki "Şekil" düğmesinin açtıkları. */
export const SEKIL: IsaretAraci[] = [
  { id: 'strikeout', ad: 'Üstünü çiz', tus: 'Ü', simge: 'ustu' },
  { id: 'squiggly', ad: 'Dalgalı çizgi', simge: 'dalgali', es: 'dalgalı alt çizgi' },
  { id: 'free-text', ad: 'Metin kutusu', tus: 'M', simge: 'metin', es: 'yazı ekle' },
  { id: 'arrow', ad: 'Ok', tus: 'O', simge: 'ok' },
  { id: 'line', ad: 'Çizgi', simge: 'cizgi' },
  { id: 'square', ad: 'Kutu', simge: 'kutu', es: 'dikdörtgen' },
  { id: 'circle', ad: 'Daire', simge: 'daire', es: 'elips yuvarlak' },
];
/** Seçili metne doğrudan uygulananlar. */
export const METIN = ['highlight', 'underline', 'strikeout', 'squiggly'];

/** Aracı açar kapatır; metin seçiliyken basılan metin aracı doğrudan ona uygulanır. */
export function useAracSec() {
  const isaret = useAnnotation();
  const etkilesim = useInteraction();
  const yardim = useCapability(Yardim);
  const { activeToolId } = useInteractionState();
  const { hasSelection } = useSelectionState();
  return useCallback(
    (id: string) => {
      uygula(isaret, id);
      if (METIN.includes(id) && hasSelection)
        // Birkaç sayfaya yayılan seçim de tek adımda geri alınır.
        yardim.grupla('pafta.isaretle', () => void isaret.createFromSelection(id).catch(() => {}));
      else etkilesim.activateTool(activeToolId === id ? 'pointer' : id);
    },
    [isaret, etkilesim, yardim, activeToolId, hasSelection],
  );
}
