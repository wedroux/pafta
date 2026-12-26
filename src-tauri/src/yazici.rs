//! Yazıcı: listesi, yetenekleri, kendi ayar penceresi ve baskı.
//! Baskı `pafta.exe --yazdir` alt sürecinde yapılır; bozuk bir PDF ya da sürücü onu düşürürse açık belge etkilenmez.
//! Yazıcıya sayfa resmi değil çizimi gider, yazılar yazıcının kendi çözünürlüğünde basılır.

use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    ffi::c_void,
    io::{BufRead, BufReader, Read, Write},
    mem::size_of,
    path::PathBuf,
    process::{ChildStdin, Command, Stdio},
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
};
use tauri::{ipc, Emitter, State};
use windows::{
    core::{w, HSTRING, PCSTR, PCWSTR, PWSTR},
    Win32::{
        Foundation::{GetLastError, HWND, POINT},
        Graphics::{Gdi::*, Printing::*},
        Storage::Xps::*,
        System::{
            Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED},
            LibraryLoader::{GetProcAddress, LoadLibraryW},
        },
    },
};

/// Yazıcının kendi penceresinde seçilenler, uygulama açık kaldıkça.
#[derive(Default)]
pub struct Ayarlar(Mutex<HashMap<String, DevMode>>);

/// Süren baskının girişi; bırakılınca alt süreç baskıyı iptal eder.
#[derive(Default)]
pub struct Baski(Mutex<Option<ChildStdin>>);

#[derive(Serialize)]
pub struct Yazici {
    ad: String,
    varsayilan: bool,
}

#[derive(Serialize)]
pub struct Kagit {
    id: i16,
    ad: String,
    /// Nokta (1/72 inç), dikey.
    w: f64,
    h: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bilgi {
    kagitlar: Vec<Kagit>,
    cift_yuz: bool,
    renkli: bool,
    en_cok_kopya: i32,
    /// Kâğıda değil dosyaya basar; yolu biz sorarız.
    dosyaya: Option<&'static str>,
    secili: Secili,
}

#[derive(Serialize)]
pub struct Secili {
    kagit: i16,
    yatay: bool,
    kopya: i16,
    cift: i16,
    renkli: bool,
}

/// Yazıcının basamadığı kenarlar, nokta: sol, üst, sağ, alt.
#[derive(Serialize)]
pub struct Pay {
    id: i16,
    w: f64,
    h: f64,
    dikey: [f64; 4],
    yatay: [f64; 4],
}

#[derive(Serialize, Deserialize)]
pub struct Is {
    yazici: String,
    ad: String,
    kopya: i16,
    harmanla: bool,
    gri: bool,
    toner: bool,
    /// Sayfayı çizim yerine resim olarak gönder.
    resim: bool,
    /// 1 tek yüz, 2 uzun kenardan, 3 kısa kenardan çevrilir.
    cift: i16,
    /// Dosyaya basan yazıcıda seçilen yol.
    cikti: Option<String>,
    yuzler: Vec<Yuz>,
}

/// Kâğıdın bir yüzü. Ölçüler nokta, başlangıç kâğıdın sol üst köşesi.
#[derive(Serialize, Deserialize)]
struct Yuz {
    kagit: i16,
    yatay: bool,
    yerler: Vec<Yer>,
    #[serde(default)]
    cizgi: Vec<[f64; 4]>,
    #[serde(default)]
    etiket: Option<(f64, f64, String)>,
}

#[derive(Serialize, Deserialize)]
struct Yer {
    /// Gönderilen PDF'teki sıra, 0'dan.
    sayfa: i32,
    /// Sayfanın basılacak parçası (oran: x, y, en, boy); yoksa tamamı.
    #[serde(default)]
    kesit: Option<[f64; 4]>,
    yer: [f64; 4],
    /// Saat yönünde çeyrek dönüş sayısı.
    don: i32,
}

/// Sürücünün ayar kaydı. Sonunda sürücüye özel bölüm vardır, bu yüzden boyu yazıcıya göre değişir.
#[derive(Clone)]
struct DevMode(Vec<u64>);

impl DevMode {
    fn bos(boy: usize) -> Self {
        DevMode(vec![0; boy.max(size_of::<DEVMODEW>()).div_ceil(8)])
    }
    fn ptr(&self) -> *const DEVMODEW {
        self.0.as_ptr().cast()
    }
    fn al(&mut self) -> &mut DEVMODEW {
        // Tampon en az bir DEVMODEW boyunda ve 8 bayta hizalıdır.
        unsafe { &mut *self.0.as_mut_ptr().cast() }
    }
    fn bayt(&self) -> Vec<u8> {
        self.0.iter().flat_map(|x| x.to_le_bytes()).collect()
    }
    fn bayttan(b: &[u8]) -> Self {
        let mut d = Self::bos(b.len());
        for (x, p) in d.0.iter_mut().zip(b.chunks_exact(8)) {
            *x = u64::from_le_bytes(p.try_into().unwrap());
        }
        d
    }
    fn secili(&mut self) -> Secili {
        let d = self.al();
        let k = unsafe { d.Anonymous1.Anonymous1 };
        Secili { kagit: k.dmPaperSize, yatay: k.dmOrientation == DMORIENT_LANDSCAPE as i16, kopya: k.dmCopies.max(1), cift: d.dmDuplex.0.max(1), renkli: d.dmColor == DMCOLOR_COLOR }
    }
    fn kagit(&mut self, kagit: i16, yatay: bool) {
        let d = self.al();
        d.dmFields = DEVMODE_FIELD_FLAGS((d.dmFields.0 | DM_PAPERSIZE.0 | DM_ORIENTATION.0) & !(DM_PAPERLENGTH.0 | DM_PAPERWIDTH.0 | DM_FORMNAME.0));
        d.Anonymous1.Anonymous1.dmPaperSize = kagit;
        d.Anonymous1.Anonymous1.dmOrientation = if yatay { DMORIENT_LANDSCAPE } else { DMORIENT_PORTRAIT } as i16;
    }
}

struct Kol(PRINTER_HANDLE);
impl Drop for Kol {
    fn drop(&mut self) {
        let _ = unsafe { ClosePrinter(self.0) };
    }
}

fn ac(ad: &str) -> Result<Kol, String> {
    let mut h = PRINTER_HANDLE::default();
    unsafe { OpenPrinterW(&HSTRING::from(ad), &mut h, None) }.map_err(|_| format!("“{ad}” yazıcısına ulaşılamadı."))?;
    Ok(Kol(h))
}

/// Ayar kaydını sürücüden geçirir. `girdi` yoksa yazıcının varsayılanı döner; `pencere` varsa kullanıcı değiştirir (vazgeçerse None).
fn surucu(ad: &str, girdi: Option<&DevMode>, pencere: Option<HWND>) -> Result<Option<DevMode>, String> {
    let (kol, ad16) = (ac(ad)?, HSTRING::from(ad));
    let boy = unsafe { DocumentPropertiesW(None, kol.0, &ad16, None, None, 0) };
    if boy <= 0 {
        return Err(format!("“{ad}” ayarlarını vermedi."));
    }
    let mut cikti = DevMode::bos(boy as usize);
    let kip = DM_OUT_BUFFER.0 | if girdi.is_some() { DM_IN_BUFFER.0 } else { 0 } | if pencere.is_some() { DM_IN_PROMPT.0 } else { 0 };
    match unsafe { DocumentPropertiesW(pencere, kol.0, &ad16, Some(cikti.al()), girdi.map(|g| g.ptr()), kip) } {
        1 => Ok(Some(cikti)),
        2 => Ok(None),
        _ => Err(format!("“{ad}” bu ayarı kabul etmedi.")),
    }
}

fn baslangic(ad: &str, ayarlar: &Ayarlar) -> Result<DevMode, String> {
    if let Some(d) = ayarlar.0.lock().unwrap().get(ad) {
        return Ok(d.clone());
    }
    Ok(surucu(ad, None, None)?.unwrap())
}

unsafe fn yazi(p: PWSTR) -> String {
    if p.is_null() { String::new() } else { unsafe { p.to_string() }.unwrap_or_default() }
}

fn listele() -> Vec<Yazici> {
    unsafe {
        let mut n = 0;
        let _ = GetDefaultPrinterW(None, &mut n);
        let mut t = vec![0u16; n as usize + 1];
        let varsayilan = if GetDefaultPrinterW(Some(PWSTR(t.as_mut_ptr())), &mut n).as_bool() { yazi(PWSTR(t.as_mut_ptr())) } else { String::new() };

        let (tur, mut gerek, mut sayi) = (PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS, 0, 0);
        let _ = EnumPrintersW(tur, PCWSTR::null(), 4, None, &mut gerek, &mut sayi);
        let mut tampon = vec![0u64; (gerek as usize).div_ceil(8)];
        let bayt = std::slice::from_raw_parts_mut(tampon.as_mut_ptr().cast::<u8>(), tampon.len() * 8);
        if gerek == 0 || EnumPrintersW(tur, PCWSTR::null(), 4, Some(bayt), &mut gerek, &mut sayi).is_err() {
            return vec![];
        }
        let mut l: Vec<Yazici> = std::slice::from_raw_parts(tampon.as_ptr().cast::<PRINTER_INFO_4W>(), sayi as usize)
            .iter()
            .map(|p| yazi(p.pPrinterName))
            .map(|ad| Yazici { varsayilan: ad == varsayilan, ad })
            .collect();
        l.sort_by_key(|y| (!y.varsayilan, y.ad.to_lowercase()));
        l
    }
}

fn kapi(ad: &str) -> Result<String, String> {
    let kol = ac(ad)?;
    let mut gerek = 0;
    unsafe {
        let _ = GetPrinterW(kol.0, 5, None, &mut gerek);
        let mut tampon = vec![0u64; (gerek as usize).div_ceil(8).max(size_of::<PRINTER_INFO_5W>() / 8)];
        let bayt = std::slice::from_raw_parts_mut(tampon.as_mut_ptr().cast::<u8>(), tampon.len() * 8);
        GetPrinterW(kol.0, 5, Some(bayt), &mut gerek).map_err(|_| format!("“{ad}” bilgisini vermedi."))?;
        Ok(yazi((*tampon.as_ptr().cast::<PRINTER_INFO_5W>()).pPortName))
    }
}

const NOKTA: f64 = 72.0 / 254.0; // 0,1 mm

fn bilgi(ad: &str, ayarlar: &Ayarlar) -> Result<Bilgi, String> {
    let kapi = kapi(ad)?;
    let (a, k) = (HSTRING::from(ad), HSTRING::from(&kapi));
    let sor = |ne| unsafe { DeviceCapabilitiesW(&a, &k, ne, None, None) };
    let n = sor(DC_PAPERS).max(0) as usize;
    let (mut id, mut olcu, mut adlar) = (vec![0u16; n], vec![POINT::default(); n], vec![0u16; n * 64]);
    // Üç liste de aynı sıradadır; sayıları tutmuyorsa sürücüye güvenilmez.
    let tamam = n > 0
        && sor(DC_PAPERSIZE) == n as i32
        && sor(DC_PAPERNAMES) == n as i32
        && unsafe {
            DeviceCapabilitiesW(&a, &k, DC_PAPERS, Some(PWSTR(id.as_mut_ptr())), None) == n as i32
                && DeviceCapabilitiesW(&a, &k, DC_PAPERSIZE, Some(PWSTR(olcu.as_mut_ptr().cast())), None) == n as i32
                && DeviceCapabilitiesW(&a, &k, DC_PAPERNAMES, Some(PWSTR(adlar.as_mut_ptr())), None) == n as i32
        };
    let kagitlar = if !tamam { vec![] } else {
        (0..n)
            .filter(|&i| olcu[i].x > 0 && olcu[i].y > 0)
            .map(|i| {
                let ad = String::from_utf16_lossy(&adlar[i * 64..][..64]);
                Kagit { id: id[i] as i16, ad: ad.split('\0').next().unwrap().trim().into(), w: olcu[i].x as f64 * NOKTA, h: olcu[i].y as f64 * NOKTA }
            })
            .collect()
    };
    let dosyaya = match kapi.to_uppercase().as_str() {
        "PORTPROMPT:" if ad.to_uppercase().contains("XPS") => Some("oxps"),
        "PORTPROMPT:" => Some("pdf"),
        _ => None,
    };
    Ok(Bilgi {
        kagitlar,
        cift_yuz: sor(DC_DUPLEX) == 1,
        renkli: sor(DC_COLORDEVICE) == 1,
        en_cok_kopya: sor(DC_COPIES).max(1),
        dosyaya,
        secili: baslangic(ad, ayarlar)?.secili(),
    })
}

/// Çizim yüzeyi; bırakılınca kapanır.
struct Dc(HDC);
impl Drop for Dc {
    fn drop(&mut self) {
        let _ = unsafe { DeleteDC(self.0) };
    }
}
impl Dc {
    fn sor(&self, ne: GET_DEVICE_CAPS_INDEX) -> i32 {
        unsafe { GetDeviceCaps(Some(self.0), ne) }
    }
}

fn pay(ad: &str, taban: &DevMode, id: i16) -> Result<Pay, String> {
    let olc = |yatay| -> Result<(f64, f64, [f64; 4]), String> {
        let mut d = taban.clone();
        d.kagit(id, yatay);
        let d = surucu(ad, Some(&d), None)?.unwrap();
        let dc = Dc(unsafe { CreateICW(w!("WINSPOOL"), &HSTRING::from(ad), None, Some(d.ptr())) });
        let (x, y) = (72.0 / dc.sor(LOGPIXELSX) as f64, 72.0 / dc.sor(LOGPIXELSY) as f64);
        if dc.0.is_invalid() || !x.is_finite() || !y.is_finite() {
            return Err(format!("“{ad}” kâğıt ölçüsünü vermedi."));
        }
        let (w, h) = (dc.sor(PHYSICALWIDTH) as f64 * x, dc.sor(PHYSICALHEIGHT) as f64 * y);
        let (sol, ust) = (dc.sor(PHYSICALOFFSETX) as f64 * x, dc.sor(PHYSICALOFFSETY) as f64 * y);
        Ok((w, h, [sol, ust, (w - sol - dc.sor(HORZRES) as f64 * x).max(0.0), (h - ust - dc.sor(VERTRES) as f64 * y).max(0.0)]))
    };
    let ((w, h, dikey), (.., yatay)) = (olc(false)?, olc(true)?);
    Ok(Pay { id, w, h, dikey, yatay })
}

/// Sürücüler yavaş olabilir (ağ yazıcısı); arayüz beklemesin diye ayrı iş parçacığında çalışır.
async fn ayri<T: Send + 'static>(is: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(is).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn yazicilar() -> Result<Vec<Yazici>, String> {
    ayri(|| Ok(listele())).await
}

#[tauri::command]
pub async fn yazici_bilgi(app: tauri::AppHandle, ad: String) -> Result<Bilgi, String> {
    ayri(move || bilgi(&ad, &tauri::Manager::state::<Ayarlar>(&app))).await
}

#[tauri::command]
pub async fn yazici_paylar(app: tauri::AppHandle, ad: String, kagitlar: Vec<i16>) -> Result<Vec<Pay>, String> {
    ayri(move || {
        let taban = baslangic(&ad, &tauri::Manager::state::<Ayarlar>(&app))?;
        kagitlar.into_iter().map(|id| pay(&ad, &taban, id)).collect()
    })
    .await
}

/// Yazıcının kendi ayar penceresi. Vazgeçilirse None.
#[tauri::command]
pub async fn yazici_ozellik(app: tauri::AppHandle, pencere: tauri::WebviewWindow, ad: String, kagit: i16, yatay: bool, cift: i16) -> Result<Option<Secili>, String> {
    let kol = pencere.hwnd().map_err(|e| e.to_string())?.0 as isize;
    ayri(move || {
        let ayarlar = tauri::Manager::state::<Ayarlar>(&app);
        let mut d = baslangic(&ad, &ayarlar)?;
        d.kagit(kagit, yatay);
        ciftle(&mut d, cift);
        // Sürücü pencerelerinin bir kısmı COM ister.
        let com = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
        let sonuc = surucu(&ad, Some(&d), Some(HWND(kol as *mut c_void)));
        if com {
            unsafe { CoUninitialize() };
        }
        Ok(sonuc?.map(|mut yeni| {
            let s = yeni.secili();
            ayarlar.0.lock().unwrap().insert(ad, yeni);
            s
        }))
    })
    .await
}

fn ciftle(d: &mut DevMode, cift: i16) {
    let d = d.al();
    d.dmFields |= DM_DUPLEX;
    d.dmDuplex = DEVMODE_DUPLEX(cift.clamp(1, 3));
}

/// Gövde: 4 bayt uzunluk, `Is` (JSON), PDF. Basılan her yüzde `yazdirma` olayı yollar.
#[tauri::command]
pub async fn yazdir(app: tauri::AppHandle, request: ipc::Request<'_>) -> Result<(), String> {
    let ipc::InvokeBody::Raw(govde) = request.body() else {
        return Err("Baskı verisi okunamadı.".into());
    };
    let govde = govde.clone();
    ayri(move || {
        let (is, _) = parcala(&govde).ok_or("Baskı verisi okunamadı.")?;
        let is: Is = serde_json::from_slice(is).map_err(|e| format!("Baskı verisi okunamadı: {e}"))?;
        let dev = baslangic(&is.yazici, &tauri::Manager::state::<Ayarlar>(&app))?.bayt();
        let mut komut = Command::new(std::env::current_exe().map_err(|e| e.to_string())?);
        komut.arg(ALT_SUREC).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        let mut surec = komut.spawn().map_err(|e| format!("Baskı başlatılamadı: {e}"))?;
        let (mut giris, cikis) = (surec.stdin.take().unwrap(), surec.stdout.take().unwrap());
        // Yazma hatası alt sürecin erken bittiğini gösterir; nedenini kendi söyler.
        let _ = giris.write_all(&(dev.len() as u32).to_le_bytes()).and_then(|_| giris.write_all(&dev)).and_then(|_| giris.write_all(&(govde.len() as u32).to_le_bytes())).and_then(|_| giris.write_all(&govde));
        drop(govde);
        let baski: State<Baski> = tauri::Manager::state(&app);
        *baski.0.lock().unwrap() = Some(giris);
        let mut son = None;
        for satir in BufReader::new(cikis).lines().map_while(Result::ok) {
            match satir.parse::<u32>() {
                Ok(n) => drop(app.emit("yazdirma", n)),
                Err(_) => son = Some(satir),
            }
        }
        baski.0.lock().unwrap().take();
        match (surec.wait(), son) {
            (Ok(d), _) if d.success() => Ok(()),
            (_, Some(s)) => Err(s),
            _ => Err("Yazdırma yarıda kaldı. Belge olduğu gibi duruyor; “Resim olarak yazdır” seçeneğini dene.".into()),
        }
    })
    .await
}

#[tauri::command]
pub fn yazdir_dur(baski: State<Baski>) {
    baski.0.lock().unwrap().take();
}

fn parcala(b: &[u8]) -> Option<(&[u8], &[u8])> {
    let n = u32::from_le_bytes(b.get(..4)?.try_into().ok()?) as usize;
    b[4..].split_at_checked(n)
}

// ---- Alt süreç ----

pub const ALT_SUREC: &str = "--yazdir";
static DUR: AtomicBool = AtomicBool::new(false);

/// Alt sürecin tamamı. Çıktısı: basılan yüz sayıları, hata olursa son satırda nedeni.
pub fn alt_surec() -> i32 {
    let oku = || -> std::io::Result<Vec<u8>> {
        let mut g = std::io::stdin().lock();
        let mut n = [0; 4];
        g.read_exact(&mut n)?;
        let mut v = vec![0; u32::from_le_bytes(n) as usize];
        g.read_exact(&mut v)?;
        Ok(v)
    };
    let sonuc = oku().and_then(|d| Ok((d, oku()?))).map_err(|e| e.to_string()).and_then(|(dev, govde)| {
        // Giriş kapanırsa (vazgeçildi ya da Pafta kapandı) baskı iptal edilir.
        std::thread::spawn(|| {
            let _ = std::io::stdin().lock().read(&mut [0]);
            DUR.store(true, Ordering::Relaxed);
        });
        let (is, pdf) = parcala(&govde).ok_or("Baskı verisi okunamadı.")?;
        bas(serde_json::from_slice(is).map_err(|e| e.to_string())?, &dev, pdf)
    });
    match sonuc {
        Ok(()) => 0,
        Err(e) => {
            println!("{}", e.replace('\n', " "));
            1
        }
    }
}

type Tutamak = *mut c_void;

/// embedpdf.dll içindeki PDFium. Aynı motorun tarayıcı sürümü ekrandaki sayfayı çizer.
struct Pdfium {
    ac: unsafe extern "system" fn(*const c_void, usize, *const u8) -> Tutamak,
    sayfa: unsafe extern "system" fn(Tutamak, i32) -> Tutamak,
    sayfa_kapat: unsafe extern "system" fn(Tutamak),
    ciz: unsafe extern "system" fn(HDC, Tutamak, i32, i32, i32, i32, i32, i32),
    saydam: unsafe extern "system" fn(Tutamak) -> i32,
    resim: unsafe extern "system" fn(i32, i32, i32, *mut c_void, i32) -> Tutamak,
    resme_ciz: unsafe extern "system" fn(Tutamak, Tutamak, i32, i32, i32, i32, i32, i32),
    resim_kapat: unsafe extern "system" fn(Tutamak),
}

impl Pdfium {
    fn yukle() -> Result<Self, String> {
        let yol: PathBuf = std::env::current_exe().map_err(|e| e.to_string())?.with_file_name("embedpdf.dll");
        unsafe {
            let m = LoadLibraryW(&HSTRING::from(yol.as_path())).map_err(|_| "Yazdırma dosyası (embedpdf.dll) bulunamadı. Pafta PDF'i yeniden kur.")?;
            macro_rules! bul {
                ($ad:literal) => {
                    std::mem::transmute(GetProcAddress(m, PCSTR(concat!($ad, "\0").as_ptr())).ok_or(concat!("embedpdf.dll eksik: ", $ad))?)
                };
            }
            let baslat: unsafe extern "system" fn() = bul!("FPDF_InitLibrary");
            baslat();
            Ok(Pdfium {
                ac: bul!("FPDF_LoadMemDocument64"),
                sayfa: bul!("FPDF_LoadPage"),
                sayfa_kapat: bul!("FPDF_ClosePage"),
                ciz: bul!("FPDF_RenderPage"),
                saydam: bul!("FPDFPage_HasTransparency"),
                resim: bul!("FPDFBitmap_CreateEx"),
                resme_ciz: bul!("FPDF_RenderPageBitmap"),
                resim_kapat: bul!("FPDFBitmap_Destroy"),
            })
        }
    }
}

const BASKI: i32 = 0x800;
const GRI: i32 = 0x08;
const BGRX: i32 = 3;
const BANT: i32 = 512;

fn bas(is: Is, dev: &[u8], pdf: &[u8]) -> Result<(), String> {
    let ad = HSTRING::from(&is.yazici);
    let mut taban = if dev.is_empty() { surucu(&is.yazici, None, None)?.unwrap() } else { DevMode::bayttan(dev) };
    ciftle(&mut taban, is.cift);
    let kapi = HSTRING::from(kapi(&is.yazici)?);
    let sor = |ne| unsafe { DeviceCapabilitiesW(&ad, &kapi, ne, None, None) };
    let mut gri = is.gri || sor(DC_COLORDEVICE) != 1;
    {
        let kopya = is.kopya.clamp(1, 999);
        // Kopyayı yazıcı çoğaltabiliyorsa sayfalar ona bir kez gider.
        let yazicida = kopya as i32 <= sor(DC_COPIES) && (kopya == 1 || is.yuzler.len() == 1 || !is.harmanla || sor(DC_COLLATE) == 1);
        let d = taban.al();
        d.dmFields |= DM_COPIES | DM_COLLATE;
        d.Anonymous1.Anonymous1.dmCopies = if yazicida { kopya } else { 1 };
        d.dmCollate = if is.harmanla { DMCOLLATE_TRUE } else { DMCOLLATE_FALSE };
        if is.gri {
            d.dmFields |= DM_COLOR;
            d.dmColor = DMCOLOR_MONOCHROME;
        }
        gri |= d.dmFields.contains(DM_COLOR) && d.dmColor == DMCOLOR_MONOCHROME;
    }
    let tekrar = if unsafe { taban.al().Anonymous1.Anonymous1.dmCopies } == is.kopya.clamp(1, 999) { 1 } else { is.kopya };

    let mut ayarlar: HashMap<(i16, bool), DevMode> = HashMap::new();
    for y in &is.yuzler {
        if let std::collections::hash_map::Entry::Vacant(e) = ayarlar.entry((y.kagit, y.yatay)) {
            let mut d = taban.clone();
            d.kagit(y.kagit, y.yatay);
            e.insert(surucu(&is.yazici, Some(&d), None)?.unwrap());
        }
    }
    let ilk = is.yuzler.first().ok_or("Yazdırılacak sayfa yok.")?;
    let mut simdiki = (ilk.kagit, ilk.yatay);

    let motor = Pdfium::yukle()?;
    let belge = unsafe { (motor.ac)(pdf.as_ptr().cast(), pdf.len(), std::ptr::null()) };
    if belge.is_null() {
        return Err("Belge baskıya hazırlanamadı.".into());
    }
    let dc = Dc(unsafe { CreateDCW(w!("WINSPOOL"), &ad, None, Some(ayarlar[&simdiki].ptr())) });
    if dc.0.is_invalid() {
        return Err(format!("“{}” yazıcısına ulaşılamadı.", is.yazici));
    }
    let (belge_adi, cikti) = (HSTRING::from(&is.ad), is.cikti.as_ref().map(HSTRING::from));
    let bilgi = DOCINFOW {
        cbSize: size_of::<DOCINFOW>() as i32,
        lpszDocName: PCWSTR(belge_adi.as_ptr()),
        lpszOutput: cikti.as_ref().map_or(PCWSTR::null(), |c| PCWSTR(c.as_ptr())),
        ..Default::default()
    };
    if unsafe { StartDocW(dc.0, &bilgi) } <= 0 {
        return Err(match unsafe { GetLastError() }.0 {
            63 | 1223 => "Yazdırma iptal edildi.".into(),
            k => format!("“{}” baskıyı kabul etmedi (hata {k}).", is.yazici),
        });
    }
    let iptal = |neden: &str| {
        unsafe { AbortDoc(dc.0) };
        Err(neden.to_string())
    };
    // Kopyalar tek tek basılıyorsa ve sıralı istenmiyorsa her yüz ard arda tekrarlanır.
    let n = is.yuzler.len();
    let mut sira: Vec<Option<usize>> = Vec::new();
    if is.harmanla || is.cift > 1 {
        for k in 0..tekrar {
            sira.extend((0..n).map(Some));
            // Tek sayıda yüz: sonraki kopya önceki yaprağın arkasına basılmasın.
            if is.cift > 1 && n % 2 == 1 && k + 1 < tekrar {
                sira.push(None);
            }
        }
    } else {
        sira.extend((0..n).flat_map(|i| (0..tekrar).map(move |_| Some(i))));
    }
    for (basilan, i) in sira.into_iter().enumerate() {
        if DUR.load(Ordering::Relaxed) {
            return iptal("Yazdırma durduruldu.");
        }
        let yuz = i.map(|i| &is.yuzler[i]);
        if let Some(y) = yuz.filter(|y| (y.kagit, y.yatay) != simdiki) {
            simdiki = (y.kagit, y.yatay);
            if unsafe { ResetDCW(dc.0, ayarlar[&simdiki].ptr()) }.is_invalid() {
                return iptal("Yazıcı kâğıt değişikliğini kabul etmedi.");
            }
        }
        if unsafe { StartPage(dc.0) } <= 0 {
            return iptal("Yazıcı sayfayı kabul etmedi.");
        }
        if let Some(y) = yuz {
            if let Err(e) = yuz_ciz(&motor, belge, &dc, y, &is, gri) {
                return iptal(&e);
            }
        }
        if unsafe { EndPage(dc.0) } <= 0 {
            return iptal(if DUR.load(Ordering::Relaxed) { "Yazdırma durduruldu." } else { "Yazıcı sayfayı almadı. Bağlı ve açık olduğuna bak." });
        }
        println!("{}", basilan + 1);
        let _ = std::io::stdout().flush();
    }
    if unsafe { EndDoc(dc.0) } <= 0 {
        return Err("Yazıcı baskıyı tamamlamadı.".into());
    }
    Ok(())
}

/// Kesit oranını döndürülmüş sayfaya taşır.
fn dondur([x, y, w, h]: [f64; 4], don: i32) -> [f64; 4] {
    match don {
        1 => [1.0 - y - h, x, h, w],
        2 => [1.0 - x - w, 1.0 - y - h, w, h],
        3 => [y, 1.0 - x - w, h, w],
        _ => [x, y, w, h],
    }
}

fn yuz_ciz(m: &Pdfium, belge: Tutamak, dc: &Dc, yuz: &Yuz, is: &Is, gri: bool) -> Result<(), String> {
    let (px, py) = (dc.sor(LOGPIXELSX) as f64 / 72.0, dc.sor(LOGPIXELSY) as f64 / 72.0);
    let (kx, ky) = (dc.sor(PHYSICALOFFSETX) as f64, dc.sor(PHYSICALOFFSETY) as f64);
    let (ax, ay) = (|x: f64| (x * px - kx).round() as i32, |y: f64| (y * py - ky).round() as i32);
    for y in &yuz.yerler {
        let sayfa = unsafe { (m.sayfa)(belge, y.sayfa) };
        if sayfa.is_null() {
            return Err(format!("{}. sayfa baskıya hazırlanamadı.", y.sayfa + 1));
        }
        let [x, ust, en, boy] = y.yer;
        let k = dondur(y.kesit.unwrap_or([0.0, 0.0, 1.0, 1.0]), y.don);
        let (sol, tepe, sag, dip) = (ax(x), ay(ust), ax(x + en), ay(ust + boy));
        // Sayfanın tamamının oturacağı kutu; basılacak parça yerine denk gelir.
        let (tam_en, tam_boy) = (en * px / k[2], boy * py / k[3]);
        let kutu = [sol as f64 - k[0] * tam_en, tepe as f64 - k[1] * tam_boy, tam_en, tam_boy];
        // Saydamlık yazıcı diline çevrilemez, kesilen büyük sayfa da gereksiz yere tam çizilir; bunlar resim olarak gider.
        let resim = is.resim || is.toner || y.kesit.is_some() || unsafe { (m.saydam)(sayfa) } != 0;
        let sonuc = unsafe {
            let hal = SaveDC(dc.0);
            IntersectClipRect(dc.0, sol, tepe, sag, dip);
            let s = if resim {
                resimle(m, sayfa, dc, [sol, tepe, sag, dip], kutu, y.don, gri, is.toner)
            } else {
                // Yer kaydırmayla verilir: motor bazı sayfaları başlangıç noktasını yok sayarak basar.
                let _ = SetViewportOrgEx(dc.0, kutu[0].round() as i32, kutu[1].round() as i32, None);
                (m.ciz)(dc.0, sayfa, 0, 0, tam_en.round() as i32, tam_boy.round() as i32, y.don, BASKI | if gri { GRI } else { 0 });
                Ok(())
            };
            let _ = RestoreDC(dc.0, hal);
            (m.sayfa_kapat)(sayfa);
            s
        };
        sonuc?;
    }
    unsafe {
        let kalem = CreatePen(PS_SOLID, (0.5 * px).round() as i32, Default::default());
        let eski = SelectObject(dc.0, kalem.into());
        for [x1, y1, x2, y2] in &yuz.cizgi {
            let _ = MoveToEx(dc.0, ax(*x1), ay(*y1), None);
            let _ = LineTo(dc.0, ax(*x2), ay(*y2));
        }
        SelectObject(dc.0, eski);
        let _ = DeleteObject(kalem.into());
        if let Some((x, y, metin)) = &yuz.etiket {
            let tip = CreateFontW((-8.0 * py) as i32, 0, 0, 0, 400, 0, 0, 0, DEFAULT_CHARSET, OUT_DEFAULT_PRECIS, CLIP_DEFAULT_PRECIS, DEFAULT_QUALITY, 0, w!("Segoe UI"));
            let eski = SelectObject(dc.0, tip.into());
            SetBkMode(dc.0, TRANSPARENT);
            let _ = TextOutW(dc.0, ax(*x), ay(*y), &metin.encode_utf16().collect::<Vec<_>>());
            SelectObject(dc.0, eski);
            let _ = DeleteObject(tip.into());
        }
    }
    Ok(())
}

/// Sayfayı bant bant resme çizip gönderir. Boş bantlar atlanır, bantların boş kenarları kırpılır: kuyruk dosyası küçülür.
#[allow(clippy::too_many_arguments)]
unsafe fn resimle(m: &Pdfium, sayfa: Tutamak, dc: &Dc, [sol, tepe, sag, dip]: [i32; 4], kutu: [f64; 4], don: i32, gri: bool, toner: bool) -> Result<(), String> {
    // Yazıcının noktasına tam bölünen çözünürlük: yazıda en çok 600, renklide 300 dpi.
    let bol = (dc.sor(LOGPIXELSX) as f64 / if gri { 600.0 } else { 300.0 }).ceil().max(1.0) as i32;
    let kucult = |v: f64| (v / bol as f64).round() as i32;
    let (en, boy) = ((sag - sol + bol - 1) / bol, (dip - tepe + bol - 1) / bol);
    if en <= 0 || boy <= 0 {
        return Ok(());
    }
    let mut tuval = vec![255u8; en as usize * BANT as usize * 4];
    let resim = unsafe { (m.resim)(en, BANT, BGRX, tuval.as_mut_ptr().cast(), en * 4) };
    if resim.is_null() {
        return Err("Sayfa bu ölçüde çizilemedi.".into());
    }
    let ton = |v: u8| if toner { 255 - ((255 - v as u32) * 55 / 100) as u8 } else { v };
    let mut baslik = BITMAPINFO256 { bas: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biPlanes: 1, biBitCount: if gri { 8 } else { 24 }, ..Default::default() }, renk: std::array::from_fn(|i| i as u32 * 0x010101) };
    let mut sonuc = Ok(());
    for y0 in (0..boy).step_by(BANT as usize) {
        if DUR.load(Ordering::Relaxed) {
            break;
        }
        let satir = BANT.min(boy - y0);
        tuval.fill(255);
        unsafe { (m.resme_ciz)(resim, sayfa, kucult(kutu[0] - sol as f64), kucult(kutu[1] - tepe as f64) - y0, kucult(kutu[2]), kucult(kutu[3]), don, BASKI | if gri { GRI } else { 0 }) };
        let dolu = |p: &[u8]| p[0] & p[1] & p[2] != 255;
        let serit = |y: i32| &tuval[(y * en * 4) as usize..][..(en * 4) as usize];
        let (mut x1, mut x2, mut y1, mut y2) = (en, 0, satir, 0);
        for y in 0..satir {
            let s = serit(y);
            if let Some(a) = s.chunks_exact(4).position(dolu) {
                (y1, y2) = (y1.min(y), y + 1);
                x1 = x1.min(a as i32);
                x2 = x2.max(s.chunks_exact(4).rposition(dolu).unwrap() as i32 + 1);
            }
        }
        if y2 == 0 {
            continue;
        }
        let (w, h) = (x2 - x1, y2 - y1);
        let adim = ((w * if gri { 1 } else { 3 }) as usize).next_multiple_of(4);
        let mut veri = vec![255u8; adim * h as usize];
        // DIB alttan yukarı saklanır; ters boyu bazı sürücüler tanımaz.
        for (cikis, y) in veri.chunks_exact_mut(adim).zip((y1..y2).rev()) {
            let s = &serit(y)[x1 as usize * 4..x2 as usize * 4];
            if gri {
                for (c, p) in cikis.iter_mut().zip(s.chunks_exact(4)) {
                    *c = ton(((p[0] as u32 * 29 + p[1] as u32 * 150 + p[2] as u32 * 77 + 128) >> 8) as u8);
                }
            } else {
                for (c, p) in cikis.chunks_exact_mut(3).zip(s.chunks_exact(4)) {
                    (c[0], c[1], c[2]) = (ton(p[0]), ton(p[1]), ton(p[2]));
                }
            }
        }
        (baslik.bas.biWidth, baslik.bas.biHeight) = (w, h);
        let n = unsafe { StretchDIBits(dc.0, sol + x1 * bol, tepe + (y0 + y1) * bol, w * bol, h * bol, 0, 0, w, h, Some(veri.as_ptr().cast()), (&raw const baslik).cast(), DIB_RGB_COLORS, SRCCOPY) };
        if n == 0 {
            sonuc = Err("Yazıcı sayfayı almadı.".to_string());
            break;
        }
    }
    unsafe { (m.resim_kapat)(resim) };
    sonuc
}

#[repr(C)]
struct BITMAPINFO256 {
    bas: BITMAPINFOHEADER,
    renk: [u32; 256],
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn kesit_sayfayla_doner() {
        let k = [0.1, 0.2, 0.3, 0.4];
        let yakin = |a: [f64; 4], b: [f64; 4]| a.iter().zip(b).all(|(x, y)| (x - y).abs() < 1e-9);
        assert!(yakin(dondur(k, 1), [0.4, 0.1, 0.4, 0.3]));
        assert!(yakin(dondur(dondur(k, 1), 1), dondur(k, 2)));
        assert!(yakin(dondur(dondur(k, 1), 3), k));
    }

    #[test]
    fn ayar_kaydi_bayttan_geri_gelir() {
        let mut d = DevMode::bos(300);
        d.kagit(9, true);
        let mut geri = DevMode::bayttan(&d.bayt());
        let s = geri.secili();
        assert_eq!((s.kagit, s.yatay, d.0.len()), (9, true, geri.0.len()));
    }

    #[test]
    fn eksik_govde_reddedilir() {
        assert!(parcala(&[]).is_none() && parcala(&[9, 0, 0, 0, 1]).is_none());
        assert_eq!(parcala(&[1, 0, 0, 0, 7, 8]), Some((&[7u8][..], &[8u8][..])));
    }
}
