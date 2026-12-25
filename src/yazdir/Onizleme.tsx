import { useEffect, useState, type CSSProperties } from 'react';
import type { Yuz } from './yerlesim';

/** Kesit oranını döndürülmüş sayfaya taşır; baskı tarafındaki eşi yazici.rs içindeki `dondur`. */
const dondur = ([x, y, w, h]: number[], don: number) => (don === 1 ? [1 - y - h, x, h, w] : don === 3 ? [y, 1 - x - w, h, w] : [x, y, w, h]);

function SayfaResmi({ yer: { sayfa, kesit, yer, don }, resim }: { yer: Yuz['yerler'][number]; resim: (sira: number) => Promise<string> }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let var_ = true;
    resim(sayfa).then((u) => var_ && setUrl(u), () => {});
    return () => void (var_ = false);
  }, [sayfa, resim]);
  const [x, y, w, h] = yer;
  const k = dondur(kesit ?? [0, 0, 1, 1], don);
  const [en, boy] = [w / k[2], h / k[3]];
  const [sol, ust] = [-k[0] * en, -k[1] * boy];
  const tasi = don === 1 ? `translate(${sol + en} ${ust}) rotate(90)` : don === 3 ? `translate(${sol} ${ust + boy}) rotate(-90)` : `translate(${sol} ${ust})`;
  return (
    <svg x={x} y={y} width={w} height={h} viewBox={`0 0 ${w} ${h}`} data-sayfa={sayfa}>
      {url && <image href={url} width={don ? boy : en} height={don ? en : boy} transform={tasi} preserveAspectRatio="none" />}
    </svg>
  );
}

/** Kâğıdın bir yüzü, yazıcıya gidecek listeden çizilir. Taralı kenar: yazıcının basamadığı yer. */
export function Onizleme({ yuz, resim, gri, toner }: { yuz: Yuz; resim: (sira: number) => Promise<string>; gri: boolean; toner: boolean }) {
  const { w, h, pay } = yuz;
  return (
    <svg className="kagit-yuzu" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Baskı önizlemesi" style={{ '--en': w, '--boy': h } as CSSProperties}>
      <g style={{ filter: gri ? 'grayscale(1)' : undefined, opacity: toner ? 0.55 : undefined }}>
        {yuz.yerler.map((y, i) => (
          <SayfaResmi key={`${i}-${y.sayfa}`} yer={y} resim={resim} />
        ))}
      </g>
      {yuz.cizgi.map((c, i) => (
        <line key={i} x1={c[0]} y1={c[1]} x2={c[2]} y2={c[3]} stroke="#000" strokeWidth={0.8} />
      ))}
      {yuz.etiket && (
        <text x={yuz.etiket[0]} y={yuz.etiket[1] + 8} fontSize={8}>
          {yuz.etiket[2]}
        </text>
      )}
      <path className="basilmaz" fillRule="evenodd" d={`M0 0H${w}V${h}H0zM${pay[0]} ${pay[1]}H${w - pay[2]}V${h - pay[3]}H${pay[0]}z`} />
    </svg>
  );
}
