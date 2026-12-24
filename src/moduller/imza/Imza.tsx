import { useEffect, useRef, useState } from 'react';
import { Pencere, Alan, Secenek } from '../../ortak/Pencere';
import { Simge } from '../../Simge';
import { baytlar, imzaPng, MUREKKEP, resimAc, sigdir, tuval, yazili, zeminsiz, type Murekkep } from './resim';
import { imzalar, imzaYaz } from './saklama';
import { useKoy } from './koy';

type Yol = 'ciz' | 'yaz' | 'foto';
type Nokta = [x: number, y: number, kalinlik: number, an: number];
const EN = 390;
const BOY = 150;
const KAT = 3;

export function ImzaPenceresi({ kapat }: { kapat: () => void }) {
  const koy = useKoy();
  const [kayitli, setKayitli] = useState(imzalar);
  const [yol, setYol] = useState<Yol>('ciz');
  const [renk, setRenk] = useState<Murekkep>('siyah');
  const [ad, setAd] = useState('');
  const [foto, setFoto] = useState<HTMLCanvasElement | null>(null);
  const [esik, setEsik] = useState(0.78);
  const [hata, setHata] = useState<string | null>(null);
  const [cizili, setCizili] = useState(false);
  const alan = useRef<HTMLCanvasElement>(null);
  const cizgiler = useRef<Nokta[][]>([]);
  const basili = useRef(false);

  const kullan = async (png: string) => {
    const resim = new Image();
    resim.src = png;
    await resim.decode();
    const h = 48;
    await koy(png, baytlar(png), sigdir((h * resim.width) / resim.height, h, 200, h));
    imzaYaz([png, ...kayitli.filter((x) => x !== png)]);
  };
  const sil = (png: string) => {
    const kalan = kayitli.filter((x) => x !== png);
    setKayitli(kalan);
    imzaYaz(kalan);
  };

  const parca = (x: CanvasRenderingContext2D, c: Nokta[], i: number) => {
    const orta = (a: Nokta, b: Nokta) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
    x.lineWidth = c[i][2];
    x.beginPath();
    if (i === 0) {
      x.arc(c[0][0], c[0][1], c[0][2] / 2, 0, 7);
      x.fill();
      return;
    }
    x.moveTo(...(i === 1 ? ([c[0][0], c[0][1]] as const) : orta(c[i - 2], c[i - 1])));
    x.quadraticCurveTo(c[i - 1][0], c[i - 1][1], ...orta(c[i - 1], c[i]));
    x.stroke();
  };
  const kalem = () => {
    const x = alan.current!.getContext('2d')!;
    x.setTransform(KAT, 0, 0, KAT, 0, 0);
    x.strokeStyle = x.fillStyle = MUREKKEP[renk];
    x.lineCap = x.lineJoin = 'round';
    return x;
  };

  // Tuval her kip ve renk değişiminde baştan boyanır.
  useEffect(() => {
    const c = alan.current;
    if (!c) return;
    const x = c.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, c.width, c.height);
    if (yol === 'ciz') {
      const k = kalem();
      cizgiler.current.forEach((z) => z.forEach((_, i) => parca(k, z, i)));
      return;
    }
    const kaynak = yol === 'yaz' ? (ad.trim() ? yazili(ad.trim(), MUREKKEP[renk]) : null) : foto && zeminsiz(foto, esik, MUREKKEP[renk]);
    if (!kaynak) return;
    // Önizleme, kaydedilecek kırpılmış hâlin kendisidir.
    const png = imzaPng(kaynak);
    if (!png) return;
    const r = new Image();
    let iptal = false;
    r.onload = () => {
      if (iptal) return;
      const s = sigdir(r.width, r.height, c.width - 40, c.height - 40);
      x.clearRect(0, 0, c.width, c.height);
      x.drawImage(r, (c.width - s.width) / 2, (c.height - s.height) / 2, s.width, s.height);
    };
    r.src = png;
    return () => void (iptal = true);
  }, [yol, renk, ad, foto, esik]);

  const ekle = async () => {
    let png: string | null = null;
    if (yol === 'ciz') {
      const c = tuval(EN * KAT, BOY * KAT);
      c.getContext('2d')!.drawImage(alan.current!, 0, 0);
      png = imzaPng(c);
    } else if (yol === 'yaz') png = imzaPng(yazili(ad.trim(), MUREKKEP[renk]));
    else if (foto) png = imzaPng(zeminsiz(foto, esik, MUREKKEP[renk]));
    if (!png) throw 'İmza boş görünüyor. Eşiği artır ya da baştan dene.';
    await kullan(png);
  };

  const nokta = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) * EN) / r.width;
    const y = ((e.clientY - r.top) * BOY) / r.height;
    const c = cizgiler.current.at(-1)!;
    const once = c.at(-1);
    // Kalemde basınç, farede hız: yavaş çizgi kalın, hızlı çizgi ince.
    const hiz = once ? Math.hypot(x - once[0], y - once[1]) / Math.max(1, e.timeStamp - once[3]) : 0;
    const hedef = e.pointerType === 'pen' ? 0.8 + e.pressure * 3.4 : Math.max(1.1, 3.4 - hiz * 1.7);
    c.push([x, y, once ? once[2] * 0.65 + hedef * 0.35 : 2.4, e.timeStamp]);
    parca(kalem(), c, c.length - 1);
  };

  const fotoSec = async (dosya?: File) => {
    if (!dosya) return;
    setHata(null);
    try {
      setFoto(await resimAc(dosya, 1200));
    } catch (h) {
      setFoto(null);
      setHata(typeof h === 'string' ? h : 'Resim açılamadı.');
    }
  };

  const hazir = yol === 'ciz' ? cizili : yol === 'yaz' ? !!ad.trim() : !!foto;

  return (
    <Pencere baslik="İmzala" ne="İmzalar yalnız bu bilgisayarda saklanır." kapat={kapat} dugme="İmzayı ekle" yap={ekle} pasif={!hazir}>
      {kayitli.length > 0 && (
        <div className="alan">
          <span>Kayıtlı imzalar</span>
          <div className="imzalar">
            {kayitli.map((png, i) => (
              <div key={png}>
                <button type="button" aria-label={`Kayıtlı imza ${i + 1} ile imzala`} onClick={() => void kullan(png).then(kapat, () => setHata('Bu kayıtlı imza açılamadı.'))}>
                  <img src={png} alt="" onError={() => sil(png)} />
                </button>
                <button type="button" className="imza-sil" aria-label={`Kayıtlı imza ${i + 1} sil`} title="Kayıtlı imzayı sil" onClick={() => sil(png)}>
                  <Simge ad="kapa" boy={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      <Secenek
        ad="Yeni imza"
        deger={yol}
        sec={(y) => (setYol(y), setHata(null))}
        secenekler={[
          ['ciz', 'Çiz'],
          ['yaz', 'Yaz'],
          ['foto', 'Fotoğraf'],
        ]}
      />
      {yol === 'yaz' && (
        <Alan ad="Adın">
          <input autoFocus value={ad} maxLength={40} onChange={(e) => setAd(e.target.value)} />
        </Alan>
      )}
      {yol === 'foto' && (
        <Alan ad="Beyaz kâğıttaki imzanın fotoğrafı">
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => void fotoSec(e.target.files?.[0])} />
        </Alan>
      )}
      <div className="imza-alani">
        <canvas
          ref={alan}
          width={EN * KAT}
          height={BOY * KAT}
          aria-label={yol === 'ciz' ? 'İmza çizim alanı' : 'İmza önizlemesi'}
          data-kip={yol}
          onPointerDown={(e) => {
            if (yol !== 'ciz' || e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            basili.current = true;
            cizgiler.current.push([]);
            nokta(e);
            setCizili(true);
          }}
          onPointerMove={(e) => basili.current && nokta(e)}
          onPointerUp={() => (basili.current = false)}
          onPointerCancel={() => (basili.current = false)}
        />
        {yol === 'ciz' && (
          <button
            type="button"
            className="yazi"
            disabled={!cizili}
            onClick={() => {
              cizgiler.current = [];
              const c = alan.current!;
              c.getContext('2d')!.clearRect(0, 0, c.width, c.height);
              setCizili(false);
            }}
          >
            Baştan
          </button>
        )}
      </div>
      {yol === 'foto' && foto && (
        <Alan ad="Eşik (soluk çizgi kayboluyorsa artır)">
          <input type="range" min={0.5} max={0.96} step={0.02} value={esik} onChange={(e) => setEsik(+e.target.value)} />
        </Alan>
      )}
      <Secenek
        ad="Mürekkep"
        deger={renk}
        sec={setRenk}
        secenekler={[
          ['siyah', 'Siyah'],
          ['mavi', 'Mavi'],
        ]}
      />
      {hata && (
        <p className="hata" role="alert">
          {hata}
        </p>
      )}
    </Pencere>
  );
}
