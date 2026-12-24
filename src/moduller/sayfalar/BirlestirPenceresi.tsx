import { useRef, useState } from 'react';
import { dosyalarSec } from '../../dosya';
import { Pencere } from '../../ortak/Pencere';
import { Simge } from '../../Simge';
import { birlestir, type Kaynak } from './birlestir';
import './stil.css';

type Ozellik = { ilk: Kaynak[]; bitti: (ad: string, veri: Uint8Array) => void; kapat: () => void };

/** Belge açık olmadan da kullanılır; belge bağlamına dokunmaz. */
export function BirlestirPenceresi({ ilk, bitti, kapat }: Ozellik) {
  const sira = useRef(0);
  const ekli = (k: Kaynak) => ({ ...k, no: sira.current++ });
  const [liste, setListe] = useState(() => ilk.map(ekli));
  const tasi = (i: number, j: number) =>
    setListe((l) => {
      const y = [...l];
      y.splice(j, 0, ...y.splice(i, 1));
      return y;
    });
  return (
    <Pencere
      baslik="Birleştir"
      ne="PDF ve fotoğraflar bu sırayla tek dosya olur."
      kapat={kapat}
      dugme="Birleştir"
      pasif={liste.length < 2}
      yap={async () => bitti(`${liste[0].ad.replace(/\.(pdf|png|jpe?g)$/i, '')} birleşik`, await birlestir(liste))}
    >
      {liste.length > 0 && (
        <ol className="bl-liste">
          {liste.map((k, i) => (
            <li key={k.no}>
              <span title={k.ad}>{k.ad}</span>
              <button type="button" className="ikon" disabled={i === 0} aria-label={`${k.ad}: yukarı taşı`} title="Yukarı" onClick={() => tasi(i, i - 1)}>
                <Simge ad="yukari" boy={16} />
              </button>
              <button type="button" className="ikon" disabled={i === liste.length - 1} aria-label={`${k.ad}: aşağı taşı`} title="Aşağı" onClick={() => tasi(i, i + 1)}>
                <Simge ad="asagi" boy={16} />
              </button>
              <button type="button" className="ikon" aria-label={`${k.ad}: listeden çıkar`} title="Çıkar" onClick={() => setListe(liste.filter((x) => x !== k))}>
                <Simge ad="kapa" boy={16} />
              </button>
            </li>
          ))}
        </ol>
      )}
      <button type="button" className="komut bl-ekle" autoFocus onClick={() => void dosyalarSec('ikisi').then((s) => setListe((l) => [...l, ...s.map(ekli)]))}>
        Dosya ekle
      </button>
    </Pencere>
  );
}
