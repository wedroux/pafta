import type { PDFDocument } from '@cantoo/pdf-lib';

export { BirlestirPenceresi } from './BirlestirPenceresi';

export type Kaynak = { ad: string; veri: () => Promise<ArrayBuffer> };

const A4: [number, number] = [595.28, 841.89];
const KENAR = 24;

/** JPEG'in EXIF yön etiketi (1-8); yoksa 1. */
function exifYonu(v: Uint8Array): number {
  const g = new DataView(v.buffer, v.byteOffset, v.byteLength);
  for (let i = 2; i + 4 <= v.length && v[i] === 0xff && v[i + 1] !== 0xda; i += 2 + g.getUint16(i + 2)) {
    if (v[i + 1] !== 0xe1 || i + 18 > v.length || g.getUint32(i + 4) !== 0x45786966) continue;
    const t = i + 10;
    const le = g.getUint16(t) === 0x4949;
    const d = t + g.getUint32(t + 4, le);
    if (d + 2 > v.length) break;
    for (let k = 0, n = g.getUint16(d, le); k < n && d + 14 + k * 12 <= v.length; k++) {
      const e = d + 2 + k * 12;
      if (g.getUint16(e, le) === 0x112) {
        const y = g.getUint16(e + 8, le);
        return y >= 1 && y <= 8 ? y : 1;
      }
    }
  }
  return 1;
}

/** Fotoğrafı A4 sayfaya oturtur. JPEG yeniden sıkıştırılmaz; EXIF yönü çizim matrisiyle uygulanır. */
async function fotograftan(v: Uint8Array, png: boolean): Promise<Uint8Array> {
  const L = await import('@cantoo/pdf-lib');
  const doc: PDFDocument = await L.PDFDocument.create();
  const resim = png ? await doc.embedPng(v) : await doc.embedJpg(v);
  const yon = png ? 1 : exifYonu(v);
  const [en, boy] = yon > 4 ? [resim.height, resim.width] : [resim.width, resim.height];
  const [sw, sh] = en > boy ? [A4[1], A4[0]] : A4;
  const olcek = Math.min((sw - 2 * KENAR) / en, (sh - 2 * KENAR) / boy);
  const w = en * olcek;
  const h = boy * olcek;
  const x = (sw - w) / 2;
  const y = (sh - h) / 2;
  const m = [
    [w, 0, 0, h, 0, 0],
    [-w, 0, 0, h, w, 0],
    [-w, 0, 0, -h, w, h],
    [w, 0, 0, -h, 0, h],
    [0, -h, -w, 0, w, h],
    [0, -h, w, 0, 0, h],
    [0, h, w, 0, 0, 0],
    [0, h, -w, 0, w, 0],
  ][yon - 1];
  const sayfa = doc.addPage([sw, sh]);
  const ad = sayfa.node.newXObject('Foto', resim.ref);
  sayfa.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(m[0], m[1], m[2], m[3], m[4] + x, m[5] + y), L.drawObject(ad), L.popGraphicsState());
  return doc.save();
}

/** Bir kaynağı birleştirmeye hazır PDF baytlarına çevirir; açılamıyorsa dosyanın adını söyleyen hata fırlatır. */
async function hazirla({ ad, veri }: Kaynak): Promise<Uint8Array> {
  const bozuk = `${ad} açılamadı: dosya bozuk ya da PDF, PNG, JPG değil.`;
  let v: Uint8Array;
  try {
    v = new Uint8Array(await veri());
  } catch {
    throw `${ad} okunamadı.`;
  }
  const png = v[0] === 0x89 && v[1] === 0x50;
  if (png || (v[0] === 0xff && v[1] === 0xd8)) return fotograftan(v, png).catch(() => Promise.reject(bozuk));
  const { motor } = await import('../../motor');
  const d = await motor.open({ kind: 'bytes', bytes: v.slice() }).catch(() => Promise.reject(bozuk));
  try {
    await d.pages.list().catch((h) => Promise.reject(h?.code === 'DocPasswordRequired' ? `${ad} parolalı. Parolayı kaldırıp yeniden ekle.` : bozuk));
    if (!d.security.allows('doc.pages.assemble')) throw `${ad} sayfa düzenlemeye karşı korumalı, eklenemiyor.`;
  } finally {
    await d.close();
  }
  return v;
}

/**
 * PDF ve fotoğrafları verilen sırayla tek PDF yapar. Motorun sayfa ekleme yolu kullanılır:
 * form alanlarını alan olarak taşır ve aynı adlıları `ad_2` diye ayırır (pdf-lib'in sayfa kopyası alanları koparır).
 * İçindekiler yalnız ilk PDF'ten gelir.
 */
export async function birlestir(kaynaklar: Kaynak[]): Promise<Uint8Array> {
  if (!kaynaklar.length) throw 'Birleştirilecek dosya yok.';
  const ilk = await hazirla(kaynaklar[0]);
  if (kaynaklar.length === 1) return ilk;
  const { motor } = await import('../../motor');
  const hedef = await motor.open({ kind: 'bytes', bytes: ilk });
  try {
    for (const k of kaynaklar.slice(1)) {
      const v = await hazirla(k);
      await hedef.pages.insert(v, 'end').catch(() => Promise.reject(`${k.ad} eklenemedi.`));
    }
    return await hedef.download();
  } finally {
    await hedef.close();
  }
}
