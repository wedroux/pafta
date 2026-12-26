/**
 * Sayfanın üstünde duran öğeye basınca alttaki metin seçilmesin, çizim başlamasın.
 * Motor basışı sahnede doğrudan dinler; React'in stopPropagation'ı kökte çalıştığı için geç kalır.
 * Parmakla kaydırma sayfaya geçmeye devam eder.
 */
export const sayfayaGecmesin = (el: HTMLElement | null) => {
  if (!el) return;
  const dur = (e: PointerEvent) => e.button === 0 && e.pointerType !== 'touch' && e.stopPropagation();
  el.addEventListener('pointerdown', dur);
  return () => el.removeEventListener('pointerdown', dur);
};

/** Basıp sürüklenen öğe: her tür işaretçiyi kendinde tutar. */
export const suruklenir = (el: HTMLElement | null) => {
  if (!el) return;
  const tut = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
  };
  el.addEventListener('pointerdown', tut);
  return () => el.removeEventListener('pointerdown', tut);
};
