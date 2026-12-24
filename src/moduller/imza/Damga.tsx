import { useState } from 'react';
import { Pencere, Alan, Secenek } from '../../ortak/Pencere';
import { useKoy } from './koy';

const RENK = { kirmizi: '#c22f1b', mavi: '#1f3f99', yesil: '#1c6b43' } as const;
const buyuk = (m: string) => m.trim().toLocaleUpperCase('tr');

/** Teknik resim kaşesi: çift çerçeve, gömülü Liberation ile gerçek yazı. */
async function damgaPdf(metin: string, renk: string) {
  const [{ PDFDocument, rgb }, { yaziGom }] = await Promise.all([import('@cantoo/pdf-lib'), import('../../ortak/pdflib')]);
  const doc = await PDFDocument.create();
  const font = await yaziGom(doc, true);
  const boyut = 18;
  const width = Math.max(96, font.widthOfTextAtSize(metin, boyut) + 32);
  const height = 36;
  const s = doc.addPage([width, height]);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(renk.slice(i, i + 2), 16) / 255);
  const color = rgb(r, g, b);
  s.drawRectangle({ x: 1, y: 1, width: width - 2, height: height - 2, borderColor: color, borderWidth: 1.6 });
  s.drawRectangle({ x: 4, y: 4, width: width - 8, height: height - 8, borderColor: color, borderWidth: 0.6 });
  s.drawText(metin, { x: (width - font.widthOfTextAtSize(metin, boyut)) / 2, y: (height - font.heightAtSize(boyut, { descender: false }) * 0.78) / 2, size: boyut, font, color });
  return { veri: await doc.save(), olcu: { width, height } };
}

export function DamgaPenceresi({ kapat }: { kapat: () => void }) {
  const koy = useKoy();
  const [metin, setMetin] = useState('Onaylandı');
  const [renk, setRenk] = useState<keyof typeof RENK>('kirmizi');
  const hazirlar = ['Onaylandı', 'Taslak', 'Gizli', 'Kopya', 'Ödendi', new Date().toLocaleDateString('tr-TR')];
  return (
    <Pencere
      baslik="Damga"
      kapat={kapat}
      dugme="Damgayı ekle"
      pasif={!metin.trim()}
      yap={async () => {
        const { veri, olcu } = await damgaPdf(buyuk(metin), RENK[renk]);
        await koy(`${renk}:${buyuk(metin)}`, veri, olcu);
      }}
    >
      <div className="hazir" role="group" aria-label="Hazır yazılar">
        {hazirlar.map((h) => (
          <button key={h} type="button" aria-pressed={metin === h} onClick={() => setMetin(h)}>
            {h}
          </button>
        ))}
      </div>
      <Alan ad="Yazı">
        <input autoFocus value={metin} maxLength={40} onFocus={(e) => e.target.select()} onChange={(e) => setMetin(e.target.value)} />
      </Alan>
      <Secenek
        ad="Renk"
        deger={renk}
        sec={setRenk}
        secenekler={[
          ['kirmizi', 'Kırmızı'],
          ['mavi', 'Mavi'],
          ['yesil', 'Yeşil'],
        ]}
      />
      <div className="kase" aria-hidden="true" style={{ color: RENK[renk] }}>
        <b>{buyuk(metin) || ' '}</b>
      </div>
    </Pencere>
  );
}
