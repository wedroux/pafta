// Takılınan yerler dosyaya yazılmaz; bu bilgisayarda, dosyanın yoluyla saklanır.
import type { Konum } from './satirlar';

/** `sayfa` 1'den başlar. */
export type Takilan = Konum & { sayfa: number };
const ANAHTAR = 'pafta-takildim';
/** Henüz diske yazılmamış belgenin işaretleri yalnız oturum boyunca durur. */
const oturum = new Map<string, Takilan[]>();

const oku = (): Record<string, Takilan[]> => {
  try {
    const k = JSON.parse(localStorage.getItem(ANAHTAR) ?? '{}');
    return k && typeof k === 'object' && !Array.isArray(k) ? k : {};
  } catch {
    return {};
  }
};
export const takilanlar = (yol: string | undefined, belgeId: string) => (yol ? oku()[yol] : oturum.get(belgeId)) ?? [];

export function takilanYaz(yol: string | undefined, belgeId: string, l: Takilan[]) {
  l = [...l].sort((p, q) => p.sayfa - q.sayfa || p.b - q.b || p.y - q.y);
  if (!yol) return void oturum.set(belgeId, l);
  const { [yol]: _, ...k } = oku();
  localStorage.setItem(ANAHTAR, JSON.stringify(l.length ? { ...k, [yol]: l } : k));
}
export const ayni = (p: Takilan, q: Takilan) => p.sayfa === q.sayfa && p.b === q.b && Math.abs(p.y - q.y) < 1e-3;
