# Pafta PDF

Windows için sade bir PDF uygulaması. Çeviri dışında her iş bilgisayarda yapılır; dosyalar hiçbir yere yüklenmez. Çeviride yalnız seçtiğin yerin ya da açık sayfanın yazısı Claude'a gider. Arayüz Türkçedir.

Kişisel kullanım için yazıldı. Tauri 2 (Rust), React 19, Vite ve TypeScript kullanır; PDF motoru EmbedPDF'tir (PDFium; ekranda WebAssembly, baskıda Windows sürümü).

## Neler yapar

**Okuma**
- Belgeleri sekmelerde açar; son açılanları ve kalınan sayfayı hatırlar.
- Belgede arama, yakınlaştırma, gece kâğıdı (dosya değişmez), açık ve koyu tema.
- Parolalı belgeleri açar.

**İşaretleme**
- Vurgu, alt çizgi, üst çizgi, dalgalı çizgi, not, kalem, metin kutusu, ok, çizgi, kutu, daire.
- Bir sözcüğü belgenin her yerinde vurgulama.
- İşaretlerin listesi; içindekiler ve yer imi ekleme, adlandırma, silme.
- İşaretleri sayfaya gömülü yeni bir kopya.

**Çalışma**
- Çözüm perdesi: sayfayı örter, her basışta bir satır (ya da paragraf) açar. Taranmış ve elle yazılmış sayfalarda, iki sütunda ve eğik taramada da çalışır.
- Takıldığın yeri işaretleme, sonra yalnız o yerleri sırayla yeniden çözme.

**Yazıyı düzeltme**
- PDF'in kendi yazısını yerinde değiştirme: satıra tıkla, yeni hâlini yaz, sonucu sayfada gör. Yazı tipi, boyu, rengi ve hizası korunur; sonuç yeni belge olarak açılır.
- Yazı tipinde olmayan harfler Windows'taki aynı ya da en yakın yazı tipiyle tamamlanır.
- Sayfanın geri kalanı her düzeltmede karşılaştırılır; başka bir yer değişecekse düzeltme yapılmaz.

**Ölçme**
- Teknik resimde mesafe, çevre ve alan. Ölçek oranla (1:50) ya da boyu bilinen bir çizgiden ayarlanır; ölçek değişince ölçüler yeniden hesaplanır.
- Ölçüleri Excel tablosu olarak alma.

**Çeviri**
- Seçilen yeri ya da açık sayfayı Türkçe, İngilizce, Almanca, Fransızca, İspanyolca ya da İtalyancaya çevirme; çeviriyi sayfaya not olarak ekleme.
- Bilgisayarda kurulu ve oturumu açık [Claude Code](https://claude.com/claude-code) ile, onun aboneliği üzerinden çalışır. API anahtarı kullanmaz. Taranmış sayfayı çevirmez.

**İmza ve form**
- İmzayı çizerek, yazarak ya da fotoğraftan alarak koyma. En çok üç imza bu bilgisayarda saklanır.
- Damga (hazır ya da kendi yazın), sayfaya PNG veya JPG ekleme.
- Form doldurma, formu temizleme, formu düz sayfaya çevirme.

**Sayfalar**
- Küçük resimlerden sürükleyerek sıralama; döndürme, çoğaltma, silme, boş sayfa ya da dosyadan sayfa ekleme.
- Sayfa ayıklama, belgeyi bölme, PDF ve fotoğrafları tek dosyada birleştirme.

**Sayfa düzeni**
- Sayfa numarası, üst ve alt bilgi, yazı ya da resim filigranı.
- Kırpma (elle ya da boş kenarları bularak).
- Bir A4 yaprağa 2, 4, 6 ya da 9 sayfa.

**Koruma**
- Karartma: seçilen yerin altındaki metni kalıcı olarak siler; belge bilgisi, ekli dosyalar ve gizli üst veriler de silinir. Sonuç yeni belge olarak açılır.
- Kişisel bilgi arama: T.C. kimlik no, telefon, e-posta, IBAN (TR), kart numarası ve yazdığın bir sözcük.
- Parola koyma (AES-256) ve kaldırma.

**Dışa aktarma**
- Word (.docx), Markdown, düz metin, Excel (.xlsx), CSV, PNG (150 ya da 300 dpi); sayfa aralığı seçilebilir. Excel ve CSV yalnız tabloları alır.
- Dosya küçültme (üç düzey).
- Belge bilgisini (başlık, yazar, konu, anahtar sözcükler) değiştirme ya da silme.

**Yazdırma**
- Yazıcı, kâğıt, kopya, gri tonlama, toner tasarrufu, iki yüz ve yazıcının kendi ayar penceresi tek pencerede; sağda kâğıdın gerçek önizlemesi ve yazıcının basamadığı kenarlar.
- Tümü, açık sayfa, ekranda görünen yer ya da sayfa aralığı; yalnız tek ya da çift sayfalar, sondan başlama.
- Sığdırma, gerçek boyut, özel ölçek; poster (kesim izi ve örtüşmeyle), kâğıt başına 2 ile 16 sayfa, kitapçık.
- Yazılar yazıcıya resim olarak değil çizim olarak gider, yazıcının kendi çözünürlüğünde basılır. Baskı ayrı bir süreçte çalışır.

**Kayıt**
- Var olan bir PDF'in üstüne yazmadan önce yedeğini alır: dosyanın ilk hâli ve son dört kayıt, `%LOCALAPPDATA%\app.pafta.desktop\yedek` altında. Yedekler eski dosyanın kopyasıdır ve diskte kalır.
- Dosya açıldıktan sonra başka bir program değiştirdiyse üstüne yazmaz, yanına kopya bırakır.

## Kurulum ve derleme

Hazır kurulum dosyası yok; kaynaktan derlenir.

Gerekenler:

- Windows 10 veya 11 ve WebView2 (Windows 11'de hazır gelir)
- [Node.js](https://nodejs.org/) 22.12 veya üstü
- [Rust](https://rustup.rs/) 1.94 veya üstü, MSVC araç takımıyla (Visual Studio C++ Build Tools)

```powershell
npm ci
```

Geliştirme penceresi:

```powershell
npx tauri dev
```

Kurulum dosyası derlemek:

```powershell
npx tauri build
```

Uygulama `src-tauri\target\release\pafta.exe`, kurulum dosyası `src-tauri\target\release\bundle\nsis\` altında oluşur. Kurulum yalnız geçerli kullanıcı içindir ve Pafta PDF'i PDF dosyalarıyla ilişkilendirir.

## Testler

Arayüz testleri `tools/` altındadır. Gerçek Microsoft Edge'i (varsayılan kurulum yolunda) ve sonuçları denetlemek için Python'u kullanır.

```powershell
pip install pymupdf pypdf pillow numpy reportlab matplotlib python-docx openpyxl
```

Önce örnek PDF'leri üretin (`test/pdf/`; Windows'taki Arial ve Cambria yazı tiplerini kullanır):

```powershell
python tools/test_pdf.py
```

Tarayıcıda çalışan testler için geliştirme sunucusu ayrı bir terminalde açık olmalı:

```powershell
npm run dev
```

Sonra istenen test tek tek çalıştırılır, örneğin:

```powershell
node tools/sayfalar.mjs
```

Gerçek uygulamayı süren testler (`isaret.mjs`, `uygulama.mjs`, `yazici.mjs`, `bellek.mjs`, `bellek2.mjs`) önce `npx tauri build` ister. `uygulama.mjs` ayrıca `cikti.mjs`'nin, `dogrula.py` ve `edge_ac.mjs` ise `isaret.mjs`'nin ürettiği dosyaları okur.

Kayıt kodunun Rust testleri (önce arayüz derlenmiş olmalı):

```powershell
npm run build
```

```powershell
cargo test --manifest-path src-tauri/Cargo.toml
```

## Bilinen sınırlar

- Dışa aktarmada formüller düz karakter olarak çıkar.
- Dışa aktarmada birleştirilmiş tablo hücreleri kaybolur.
- Yazı satır satır düzeltilir; uzayan yazı alt satıra kaymaz. Yeni satır eklenemez.
- Taranmış yazı, üst üste basılmış yazı ve sağdan sola yazılar düzeltilemez.
- Yazıyı düzeltmek belge bilgisini, içindekileri ve ekli dosyaları temizlemez. Gizli bilgi için karartma kullanın.
- Taranmış sayfalardaki yazı alınamaz; OCR yoktur.
- Çözüm perdesi üç ve daha çok sütunu ayırmaz; büyük şekilleri eşit parçalarla açar.
- Takıldığın yerler PDF'e yazılmaz; bu bilgisayarda, dosyanın yoluyla saklanır. Dosya taşınırsa ya da adı değişirse görünmez.
- Birleştirmede içindekiler yalnız ilk PDF'ten gelir.
- Kırpma içeriği silmez, gizler. Gizli bilgi için karartma kullanın.
- Kişisel bilgi araması resimdeki yazıyı görmez; alışılmadık yazımları da kaçırabilir.
- İşaretler sayfaya gömülünce not metinleri kaybolur.
- Yalnız üretilmiş örnek dosyalarla sınandı; Adobe Acrobat'ta denenmedi.

## Üçüncü taraf lisansları

Doğrudan bağımlılıklar (lisanslar paketlerin kendi bildirimidir):

| Bileşen | Lisans |
| --- | --- |
| `@embedpdf/core`, `core-geometry`, `engine`, `engine-core`, `engine-runtime-win32-x64`, `react` | Apache-2.0 |
| `@cantoo/pdf-lib`, `@pdf-lib/fontkit` | MIT |
| `docx`, `fflate`, `react`, `react-dom` | MIT |
| `@tauri-apps/api` | Apache-2.0 veya MIT |
| `tauri`, `tauri-plugin-dialog`, `tauri-plugin-single-instance` | Apache-2.0 veya MIT |
| `serde`, `serde_json`, `windows` | MIT veya Apache-2.0 |
| Liberation Sans yazı tipi (`public/yazi/`) | GPL v2, yazı tipi gömme istisnasıyla ([metin](public/yazi/LICENSE_LIBERATION)) |

- EmbedPDF'in motoru (WebAssembly ve baskıda kullanılan `embedpdf.dll`) [PDFium](https://pdfium.googlesource.com/pdfium/)'dan türetilmiştir (paketin `NOTICE.md` dosyası).
- Dolaylı bağımlılıkların çoğu MIT veya Apache-2.0'dır. npm tarafında ayrıca BSD-3-Clause, 0BSD ve Zlib; Rust tarafında ayrıca MPL-2.0, Unicode-3.0, BSD-3-Clause ve Zlib lisanslı paketler vardır.

Pafta PDF'in kendi kodu [MIT lisansı](LICENSE) altındadır. Yukarıdaki üçüncü taraf bileşenler kendi lisanslarıyla gelir.

## English summary

Pafta PDF is a simple, local-only PDF app for Windows with a Turkish interface, built with Tauri 2, React and EmbedPDF (PDFium). It reads and annotates PDFs, fills and signs forms, reveals worked solutions line by line for self-testing, reorders, merges and splits pages, redacts, sets passwords and exports to Word, Markdown, text, Excel, CSV and PNG. There is no prebuilt installer: run `npm ci`, then `npx tauri build` (Node 22.12+, Rust 1.94+, WebView2). Pafta PDF's own code is MIT licensed; third-party components keep their own licenses.
