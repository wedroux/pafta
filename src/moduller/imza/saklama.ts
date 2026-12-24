// Kayıtlı imzalar yalnız bu bilgisayarda: en çok üç küçük PNG.
const ANAHTAR = 'pafta-imza';

export function imzalar(): string[] {
  try {
    const l = JSON.parse(localStorage.getItem(ANAHTAR) ?? '[]');
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string' && x.startsWith('data:image/png;base64,')).slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function imzaYaz(liste: string[]) {
  // Depo dolu ya da kapalıysa imza yine de belgeye konur, yalnız hatırlanmaz.
  try {
    localStorage.setItem(ANAHTAR, JSON.stringify(liste.slice(0, 3)));
  } catch (h) {
    console.warn(h);
  }
}
