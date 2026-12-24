import { redactionPlugin } from '@embedpdf/react/redaction';
import type { Arac, Modul } from '../../modul';
import { Serit, Taramalar, useKarart } from './karart';
import { KisiselBul } from './kisisel';
import { ParolaKaldir, ParolaKoy } from './parola';
import { DUZEN } from './duzen';
import './stil.css';

const useAraclar = (): Arac[] => {
  const karart = useKarart();
  return [
    ...DUZEN,
    { id: 'karart', ad: 'Karart', ne: 'Seçtiğin yeri dosyadan kalıcı olarak siler.', es: 'sansür gizle sil redaksiyon', tus: 'R', grup: 'Koru', yap: karart },
    { id: 'kisisel-bul', ad: 'Kişisel bilgiyi bul', ne: 'Kimlik no, telefon, e-posta, IBAN, kart.', es: 'tc kvkk karart sansür', grup: 'Koru', Pencere: KisiselBul },
    { id: 'parola-koy', ad: 'Parola koy', es: 'şifre şifrele kilitle', grup: 'Koru', Pencere: ParolaKoy },
    { id: 'parola-kaldir', ad: 'Parolayı kaldır', es: 'şifre kilidi aç', grup: 'Koru', Pencere: ParolaKaldir },
  ];
};

export const koruma: Modul = {
  useAraclar,
  Sabit: Serit,
  Katman: Taramalar,
  eklentiler: [redactionPlugin({ overlay: { fill: '#000000' } })],
};
