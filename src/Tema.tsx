import { useEffect, useState } from 'react';
import { Simge } from './Simge';

const kok = document.documentElement;
const kayitli = localStorage.getItem('pafta-tema');
kok.dataset.tema = kayitli ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'koyu' : 'acik');

/** Tema öbür hâline geçer; açık düğmeler `pafta-tema` olayıyla kendini yeniler. */
export function temaDegistir() {
  const yeni = kok.dataset.tema === 'koyu' ? 'acik' : 'koyu';
  kok.dataset.tema = yeni;
  localStorage.setItem('pafta-tema', yeni);
  dispatchEvent(new Event('pafta-tema'));
}

export function TemaDugmesi() {
  const [tema, setTema] = useState(kok.dataset.tema!);
  useEffect(() => {
    const t = () => setTema(kok.dataset.tema!);
    addEventListener('pafta-tema', t);
    return () => removeEventListener('pafta-tema', t);
  }, []);
  const yeni = tema === 'koyu' ? 'acik' : 'koyu';
  const ad = yeni === 'koyu' ? 'Koyu temaya geç' : 'Açık temaya geç';
  return (
    <button
      className="ikon"
      title={ad}
      aria-label={ad}
      onClick={temaDegistir}
    >
      <Simge ad={tema === 'koyu' ? 'gunes' : 'ay'} />
    </button>
  );
}
