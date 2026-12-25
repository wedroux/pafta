import { createContext, useContext, type ComponentType } from 'react';
import type { AnyPlugin } from '@embedpdf/core';
import type { Dosya } from './dosya';
import type { SimgeAdi } from './Simge';

export const GRUPLAR = ['Sayfalar', 'Çalış', 'Çevir', 'İşaretle', 'Ölç', 'İmzala ve doldur', 'Sayfa düzeni', 'Koru', 'Dışa aktar', 'Görünüm', 'Belge'] as const;
export type Grup = (typeof GRUPLAR)[number];

/** Açık belgenin kabuğu. Araçlar belgeye ve diske yalnız buradan ulaşır. */
export type Baglam = {
  belgeId: string;
  dosya: Dosya;
  /** Uzantısız ad. */
  ad: string;
  /** 1'den başlar. */
  sayfa: number;
  toplam: number;
  /** Belgenin kaydedilmemiş işaretler dahil güncel hâli. Parolalı belge parolalı gelir; `ortak/pdflib` açar. */
  veri: () => Promise<Uint8Array>;
  /** Sonucu yeni sekmede, kaydedilmemiş belge olarak açar. Özgün belgeye dokunulmaz. */
  yeniBelge: (ad: string, veri: Uint8Array, sifre?: string) => void;
  bildir: (mesaj: string) => void;
  /** Başka bir aracı çalıştırır. */
  arac: (id: string) => void;
  /** Sol paneli açar; null kapatır. */
  panel: (id: string | null) => void;
  acikPanel: string | null;
};

export type Arac = {
  id: string;
  ad: string;
  /** Menüde fareyle üstüne gelince çıkan tek satırlık açıklama. */
  ne?: string;
  /** Ctrl K'de bulunması için eş anlamlılar. */
  es?: string;
  /** Tek harfse kısayol olarak kendiliğinden bağlanır; başka metin yalnız gösterilir. */
  tus?: string;
  grup: Grup;
  /** Ekranda zaten düğmesi ya da başka bir aracın penceresinde seçeneği var: menüde yinelenmez, Ctrl K'de bulunur. */
  yerinde?: true;
  /** Ya `yap` ya `Pencere`. */
  yap?: (b: Baglam) => unknown;
  Pencere?: ComponentType<{ kapat: () => void }>;
};

export type Panel = { id: string; ad: string; simge: SimgeAdi; Bilesen: ComponentType };

export type Modul = {
  /** Belge içinde çağrılan kanca: motorun kancaları ve `useBaglam` kullanılabilir. */
  useAraclar: () => Arac[];
  eklentiler?: AnyPlugin[];
  /** Her sayfanın üstüne çizilen katman (Stage sayfa kapsamında). */
  Katman?: ComponentType;
  /** Sahnenin üstünde duran balon ve menüler (Stage overlay). */
  Ustluk?: ComponentType;
  /** Belge açıkken hep duran parça (şerit, kısayol dinleyici). */
  Sabit?: ComponentType;
  paneller?: Panel[];
};

export const BaglamKabi = createContext<Baglam | null>(null);
export const useBaglam = () => useContext(BaglamKabi)!;
