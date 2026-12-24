import { createCapabilityToken, definePlugin, type DocumentHandle } from '@embedpdf/core';

/** Motorun dışarı açmadığı iki şey: birçok değişikliği tek geri alma adımı yapmak ve sayfa metnini okumak. */
export const Yardim = createCapabilityToken<{ grupla: (ad: string, is: () => void) => void; belge: DocumentHandle }>('pafta-isaret');

export const yardimPlugin = definePlugin({
  id: 'pafta-isaret',
  token: Yardim,
  scope: 'document',
  create: (ctx) => ({
    api: {
      // Yalnız `is` dönmeden sıraya giren değişiklikler gruba katılır.
      grupla: (ad: string, is: () => void) => ctx.changes.group({ key: ad }, is),
      belge: ctx.doc,
    },
  }),
});
