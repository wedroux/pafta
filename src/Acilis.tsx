import { useState } from 'react';
import { dosyalarSec, dosyaSec, sonlar, yoldan, type Dosya, type Secilen } from './dosya';
import { BirlestirPenceresi } from './moduller/sayfalar/BirlestirPenceresi';
import { Simge, type SimgeAdi } from './Simge';
import { TemaDugmesi } from './Tema';

/** `sonra`: belge açılınca başlayacak araç ya da panel. */
const ISLER: { ad: string; ne: string; simge: SimgeAdi; sonra?: string }[] = [
  { ad: 'Oku', ne: 'Altını çiz, not al, kaldığın yerden sür.', simge: 'oku' },
  { ad: 'İmzala', ne: 'Formu doldur, imzanı koy.', simge: 'imza', sonra: 'imzala' },
  { ad: 'Birleştir', ne: 'PDF ve fotoğrafları sırayla tek dosya yap.', simge: 'birlestir', sonra: 'birlestir' },
  { ad: 'Sayfaları düzenle', ne: 'Sırala, döndür, sil, ekle.', simge: 'sayfalar', sonra: 'sayfalar' },
];
const KISA_ISLER: [string, string][] = [
  ['Word’e çevir', 'disa-docx'],
  ['Markdown’a çevir', 'disa-md'],
  ['Küçült', 'kucult'],
  ['Karart', 'karart'],
  ['Parola koy', 'parola-koy'],
  ['Yazdır', 'yazdir'],
];

export function Acilis({ ac }: { ac: (d: Dosya | null) => void }) {
  const [liste] = useState(sonlar);
  const son = liste[0];
  const [birlesen, setBirlesen] = useState<Secilen[] | null>(null);
  const sec = async (sonra?: string) => {
    if (sonra === 'birlestir') {
      const l = await dosyalarSec('ikisi');
      if (l.length) setBirlesen(l);
      return;
    }
    const d = await dosyaSec();
    if (d) ac({ ...d, sonra });
  };

  return (
    <div className="masa">
      <div className="cetvel ust" aria-hidden />
      <div className="cetvel sol" aria-hidden />
      <main className="pafta">
        <header>
          <h1>Ne yapacaksın?</h1>
          <p>Bir iş seç ya da PDF’i buraya bırak.</p>
        </header>

        <div className="isler">
          {ISLER.map((i) => (
            <button key={i.ad} onClick={() => sec(i.sonra)}>
              <Simge ad={i.simge} boy={30} />
              <strong>{i.ad}</strong>
              <span>{i.ne}</span>
            </button>
          ))}
        </div>
        <nav className="kisa-isler" aria-label="Kısa işler">
          {KISA_ISLER.map(([ad, sonra]) => (
            <button key={sonra} onClick={() => sec(sonra)}>
              {ad}
            </button>
          ))}
        </nav>

        <footer>
          <section className="son">
            {liste.length > 1 && <h2>Son açılanlar</h2>}
            {liste.slice(1, 5).map((s) => (
              <button key={s.yol} onClick={() => ac(yoldan(s.yol))} title={s.yol}>
                <span>{s.ad.replace(/\.pdf$/i, '')}</span>
                <i>
                  {s.sayfa}/{s.toplam}
                </i>
              </button>
            ))}
          </section>

          {/* Antet: teknik resimdeki bilgi kutusu. Burada kaldığın kitabı tutar. */}
          <section className="antet">
            {son ? (
              <button className="devam" onClick={() => ac(yoldan(son.yol))} title={son.yol}>
                <small>Kaldığın yer</small>
                <strong>{son.ad.replace(/\.pdf$/i, '')}</strong>
                <span className="ilerleme" style={{ '--o': son.sayfa / Math.max(1, son.toplam) } as React.CSSProperties} />
              </button>
            ) : (
              <div className="devam">
                <small>Kaldığın yer</small>
                <strong>Henüz bir şey açmadın</strong>
              </div>
            )}
            <div>
              <small>Sayfa</small>
              <b>{son ? `${son.sayfa} / ${son.toplam}` : '–'}</b>
            </div>
            <div>
              <small>Tarih</small>
              <b>{new Date().toLocaleDateString('tr-TR')}</b>
            </div>
            <div className="marka">
              <b>PAFTA PDF</b>
              <TemaDugmesi />
            </div>
          </section>
        </footer>
      </main>
      {birlesen && (
        <BirlestirPenceresi
          ilk={birlesen}
          bitti={(ad, veri) => ac({ ad: `${ad.replace(/\.pdf$/i, '')}.pdf`, yeni: true, veri: async () => veri.slice().buffer as ArrayBuffer })}
          kapat={() => setBirlesen(null)}
        />
      )}
    </div>
  );
}
