import { pageEditPlugin } from '@embedpdf/react/page-edit';
import type { Arac, Modul } from '../../modul';
import { useIslemler } from './islemler';
import { SayfaPaneli } from './Panel';
import { AyiklaPenceresi, BirlestirBelgede, BolPenceresi } from './Pencereler';

function useAraclar(): Arac[] {
  const is = useIslemler();
  return [
    { id: 'sayfa-sola', ad: 'Sayfayı sola döndür', ne: 'Seçili ya da bulunulan sayfa; dosyaya kaydedilir.', es: 'çevir kalıcı', grup: 'Sayfalar', yap: (b) => is.dondur(b, -90) },
    { id: 'sayfa-saga', ad: 'Sayfayı sağa döndür', ne: 'Seçili ya da bulunulan sayfa; dosyaya kaydedilir.', es: 'çevir kalıcı', grup: 'Sayfalar', yap: (b) => is.dondur(b, 90) },
    { id: 'sayfa-cogalt', ad: 'Sayfayı çoğalt', es: 'kopyala tekrarla', grup: 'Sayfalar', yap: is.cogalt },
    { id: 'sayfa-sil', ad: 'Sayfayı sil', es: 'kaldır çıkar', grup: 'Sayfalar', yap: is.sil },
    { id: 'sayfa-bos', ad: 'Boş sayfa ekle', es: 'yeni sayfa', grup: 'Sayfalar', yap: is.bosEkle },
    { id: 'sayfa-dosyadan', ad: 'Dosyadan sayfa ekle', es: 'pdf fotoğraf resim araya koy', grup: 'Sayfalar', yap: is.dosyadanEkle },
    { id: 'sayfa-ayikla', ad: 'Sayfa ayıkla', ne: 'Seçtiğin sayfalardan yeni belge.', es: 'çıkar aralık extract', grup: 'Sayfalar', Pencere: AyiklaPenceresi },
    { id: 'birlestir', ad: 'Birleştir', ne: 'PDF ve fotoğrafları tek dosya yap.', es: 'ekle merge', grup: 'Sayfalar', Pencere: BirlestirBelgede },
    { id: 'bol', ad: 'Böl', ne: 'Belgeyi ayrı dosyalara ayır.', es: 'parçala split', grup: 'Sayfalar', Pencere: BolPenceresi },
  ];
}

export const sayfalar: Modul = {
  useAraclar,
  eklentiler: [pageEditPlugin()],
  paneller: [{ id: 'sayfalar', ad: 'Sayfalar', simge: 'sayfalar', Bilesen: SayfaPaneli }],
};
