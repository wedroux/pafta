import type { Arac } from '../../../modul';
import { BilgiPenceresi, FiligranPenceresi, KirpPenceresi, NumaraPenceresi, YaprakPenceresi } from './pencereler';
import './stil.css';

export const DUZEN: Arac[] = [
  { id: 'numara', ad: 'Sayfa numarası ekle', es: 'numaralandır', grup: 'Sayfa düzeni', Pencere: NumaraPenceresi },
  { id: 'ustbilgi', ad: 'Üst ve alt bilgi', es: 'başlık dipnot tarih header footer', grup: 'Sayfa düzeni', Pencere: BilgiPenceresi },
  { id: 'filigran', ad: 'Filigran', es: 'damga taslak watermark', grup: 'Sayfa düzeni', Pencere: FiligranPenceresi },
  { id: 'kirp', ad: 'Kırp', es: 'kenar boşluk kes', grup: 'Sayfa düzeni', Pencere: KirpPenceresi },
  { id: 'yaprak', ad: 'Bir yaprağa birkaç sayfa', es: 'çoklu basım ders notu 2li 4lü', grup: 'Sayfa düzeni', Pencere: YaprakPenceresi },
];
