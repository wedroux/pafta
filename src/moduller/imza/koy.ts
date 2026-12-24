import { useStamp } from '@embedpdf/react/stamp';

/** Aynı resim oturumda ikinci kez kitaplığa eklenmez. */
const eklenen = new Map<string, string>();

/** Resmi ya da tek sayfalık PDF'i imlece bağlar; tıklanan yere konur. Ölçü PDF puntosudur. */
export function useKoy() {
  const damga = useStamp();
  return async (anahtar: string, veri: Uint8Array, olcu: { width: number; height: number }) => {
    let id = eklenen.get(anahtar);
    if (!id || !damga.getAsset(id)) {
      id = (await damga.createAsset({ source: veri, size: olcu, label: 'Pafta' })).asset.id;
      eklenen.set(anahtar, id);
    }
    await damga.armAsset(id);
  };
}
