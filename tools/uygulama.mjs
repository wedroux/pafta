// Gerçek uygulamada yeni özellikler: yalnız Windows'un dosya pencereleri taklit edilir, diske yazma ve sanal yazıcıya baskı gerçektir.
import { spawn, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { baglan, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';
const kok = new URL('../', import.meta.url), yol = (u) => fileURLToPath(new URL(u, kok));
const D = join(fileURLToPath(CIKTI), 'uygulama ğş'); rmSync(D, { recursive: true, force: true }); mkdirSync(D);
for (const f of ['tablet.pdf', 'form.pdf', 'yazilar.pdf', 'cozumlu.pdf']) copyFileSync(yol('test/pdf/' + f), join(D, f));
copyFileSync(yol('test/out/cikti/ornek.pdf'), join(D, 'ornek.pdf'));
const port = 9778;
const p = spawn(yol('src-tauri/target/release/pafta.exe'), [join(D, 'ornek.pdf')], { stdio: 'ignore', env: { ...process.env, PAFTA_TEST_KIMLIK: 'app.pafta.test', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection` } });
const s = await baglan(port); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const py = (k, ...a) => execFileSync('python', ['-X', 'utf8', '-c', k, ...a], { encoding: 'utf8' }).trim();
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(250); };
const sec = (v) => s.js(`globalThis.__sec=${JSON.stringify(v)}`);
const arac = async (ad) => { await s.arac(ad); await bekle(400); };
const sekme = () => s.js(`document.querySelector('.sekme[data-secili=true]').innerText.trim()`);
const bildirim = () => s.js(`document.querySelector('.bildirim')?.innerText ?? ''`);
const kapandi = (ms = 20000) => s.olana(`!document.querySelector('.pencere')||document.querySelector('.pencere .hata')`, ms).then(() => bekle(400)).then(() => s.js(`document.querySelector('.pencere .hata')?.innerText ?? null`));
const onayla = () => s.js(`document.querySelector('.pencere .dolu').click()`);
const acil = async (ad) => { await sec(join(D, ad)); await tus('o', 79, 2); await s.olana(`document.querySelector('.sekme[data-secili=true]')?.innerText.trim()===${JSON.stringify(ad.replace('.pdf', ''))}`); await s.olana(SAYFA_CIZILDI); await bekle(700); };
const farkli = async (ad) => { await sec(join(D, ad)); await tus('S', 83, 10); await s.olana(`document.querySelector('.bildirim')?.innerText==='Kaydedildi'`); await bekle(300); };
try {
  await s.olana(SAYFA_CIZILDI);
  // Windows'un dosya pencereleri: istek uygulamaya ulaşmadan yanıtlanır.
  await s.js(`(()=>{const f=window.fetch;window.fetch=(u,...k)=>decodeURIComponent(String(u?.url??u)).includes('plugin:dialog')?Promise.resolve(new Response(JSON.stringify(globalThis.__sec??null),{headers:{'Tauri-Response':'ok','Content-Type':'application/json'}})):f(u,...k)})()`);
  await sec('taklit');
  // Olmayan bir komutla denenir: yakalanmıyorsa gerçek pencere açılmadan durulur.
  const taklit = await s.js(`window.__TAURI_INTERNALS__.invoke('plugin:dialog|deneme').catch(e=>'yakalanmadı: '+e)`);
  if (taklit !== 'taklit') throw new Error(taklit);
  await acil('ornek.pdf');
  // Dışa aktarma
  await sec(join(D, 'ornek.docx')); await tus('e', 69, 2); await onayla(); bak('Word', [await kapandi(), existsSync(join(D, 'ornek.docx'))], [null, true]);
  bak('Word içeriği', py(`import docx,sys;d=docx.Document(sys.argv[1]);print(d.paragraphs[0].style.name,'|',d.paragraphs[0].text,'|',len(d.tables))`, join(D, 'ornek.docx')), 'Heading 1 | Isı Transferi ve Akışkanlar | 2');
  for (const beklenen of ['ornek', 'ornek (2)']) { await sec(D); await arac('Markdown (.md)'); await onayla(); bak('Markdown klasörü ' + beklenen, [await kapandi(), readdirSync(join(D, beklenen)).sort()], [null, ['ornek-resim-1.' + (existsSync(join(D, beklenen, 'ornek-resim-1.jpg')) ? 'jpg' : 'png'), 'ornek.md']]); }
  // Yazdırma: yazıcı listesi ve kâğıtlar Windows'tan gelir, sanal yazıcıya gerçekten basılır
  await tus('p', 80, 2); await s.olana(`!!document.querySelector('.yazdir .kagit-yuzu image')`); await bekle(300); await s.cek('app-yazdir.png');
  bak('kurulu yazıcılar listede', await s.js(`[...document.querySelector('.yazdir select').options].some(o=>o.text==='Microsoft Print to PDF')`));
  const varsayilan = execFileSync('powershell.exe', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8;(Get-CimInstance Win32_Printer | Where-Object Default).Name'], { encoding: 'utf8' }).trim(); bak('varsayılan yazıcı seçili gelir', await s.js(`document.querySelector('.yazdir select').value`), varsayilan);
  // Her yazıcının bilgisi okunur, hiçbirine basılmaz.
  const yaziciSec = async (ad) => { await s.js(`(()=>{const e=document.querySelector('.yazdir select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(ad)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await bekle(1200); };
  for (const ad of await s.js(`[...document.querySelector('.yazdir select').options].map(o=>o.value)`)) { await yaziciSec(ad); const d = await s.js(`(()=>{const k=document.querySelectorAll('.yazdir select')[1];return {kagit:k?.options.length??0,secili:k?.selectedOptions[0]?.text,hazir:!!document.querySelector('.yazdir .dolu:not(:disabled)'),hata:document.querySelector('.yazdir .hata')?.textContent,olcu:document.querySelector('.yz-onizleme')?.innerText.split('\\n').slice(0,2)}})()`); console.log('     ', ad, JSON.stringify(d)); if (/LaserJet/.test(ad)) await s.cek('app-yazdir-lazer.png'); bak('yazıcı okunur: ' + ad, d.kagit > 0 && d.hazir); }
  await s.js(`(()=>{const e=document.querySelector('.yazdir select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'Microsoft Print to PDF');e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await bekle(300); await s.olana(`!!document.querySelector('.yazdir .dolu:not(:disabled)')`);
  // Yanlış yazıcıya kâğıt gitmesin: seçim tutmadıysa basılmaz.
  if ((await s.js(`document.querySelector('.yazdir select').value`)) !== 'Microsoft Print to PDF') throw new Error('sanal yazıcı seçilemedi');
  await sec(join(D, 'baski.pdf')); await onayla(); bak('yazdırma', [await kapandi(60000), await bildirim()], [null, 'Dosyaya yazdırıldı']); for (let i = 0; i < 40 && !(existsSync(join(D, 'baski.pdf')) && readFileSync(join(D, 'baski.pdf')).subarray(-1024).includes('%%EOF')); i++) await bekle(250);
  bak('basılan dosya', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);print(len(d),[round(x) for x in d[0].rect[2:]],len(d[0].get_drawings())>50)`, join(D, 'baski.pdf')), '3 [595, 842] True'); // yazılar çizim olarak basılır
  // Sayfa numarası: gömülü yazı, önizleme, yeni belge, farklı kaydet
  await arac('Sayfa numarası ekle'); await bekle(1500); await s.cek('app-numara.png'); bak('önizleme çizildi', await s.js(`document.querySelector('.duzen-onizleme canvas').width>100`)); await onayla(); bak('numara', await kapandi(), null);
  await s.olana(SAYFA_CIZILDI); await bekle(500); await farkli('numarali.pdf');
  bak('numaralı dosya diskte', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);print(len(d),[p.get_text().strip().split(chr(10))[-1] for p in d])`, join(D, 'numarali.pdf')), "3 ['1', '2', '3']");
  // Parola
  await arac('Parola koy'); for (const i of [0, 1]) { await s.js(`document.querySelectorAll('.pencere input')[${i}].focus()`); await s.cmd('Input.insertText', { text: 'dene-12' }); } await bekle(100); await onayla(); bak('parola', await kapandi(), null);
  await s.olana(SAYFA_CIZILDI); await bekle(500); await farkli('kilitli.pdf');
  bak('parolalı dosya diskte', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);n=d.needs_pass;print(bool(n),bool(d.authenticate('dene-12')),len(d))`, join(D, 'kilitli.pdf')), 'True True 3');
  // Karartma
  await acil('ornek.pdf'); await arac('Kişisel bilgiyi bul'); await s.js(`document.querySelector('.pencere input[type=text]').focus()`); await s.cmd('Input.insertText', { text: 'Alüminyum' }); await s.dugme('Belgede ara'); await s.olana(`!!document.querySelector('.koruma-bulgular')`); await s.dugme('1 bulguyu işaretle'); await bekle(600);
  await s.dugme('Uygula'); await s.olana(`!!document.querySelector('.pencere .dolu:not(:disabled)')`); await onayla(); bak('karartma', await kapandi(40000), null); await s.olana(SAYFA_CIZILDI); await bekle(500); await farkli('karartilmis.pdf');
  bak('sözcük gitti', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);t=''.join(p.get_text() for p in d);print('Alüminyum' in t,'Çelik' in t)`, join(D, 'karartilmis.pdf')), 'False True');
  // Birleştirme: iki dosya gerçek okuma komutuyla
  await s.dugme('Açılış'); await bekle(400); await sec([join(D, 'tablet.pdf'), join(D, 'form.pdf')]); await s.js(`[...document.querySelectorAll('.isler button')].find(b=>b.querySelector('strong').innerText==='Birleştir').click()`); await s.olana(`document.querySelectorAll('.bl-liste li').length===2`); await onayla(); bak('birleştirme', await kapandi(), null); await s.olana(SAYFA_CIZILDI); await bekle(500);
  bak('birleşen sekme', await sekme(), 'tablet birleşik'); await farkli('birlesik.pdf'); bak('birleşen dosya diskte', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);print(len(d))`, join(D, 'birlesik.pdf')), String(3 + +py(`import pymupdf,sys;print(len(pymupdf.open(sys.argv[1])))`, join(D, 'form.pdf'))));
  // Yazıyı düzelt: belgede olmayan harfler Windows'un gerçek yazı tipinden gelir
  await acil('yazilar.pdf'); await tus('y', 89); await s.olana(`document.querySelectorAll('.duzelt button').length>5`);
  await s.js(`[...document.querySelectorAll('.duzelt button')].find(b=>b.getAttribute('aria-label')==='Düzelt: The yield point is 250 MPa here.').click()`); await s.olana(`document.activeElement?.getAttribute('aria-label')==='Yazının yeni hâli'`);
  await s.js('document.activeElement.select()'); await s.cmd('Input.insertText', { text: 'Akma sınırı işte 250 MPa.' }); await s.olana(`!!document.querySelector('.duzelt img')`); await bekle(300); await s.cek('app-duzelt.png');
  await s.dugme('Uygula'); await s.olana(`document.querySelector('.sekme[data-secili=true]').innerText.trim()==='yazilar-duzeltilmis'`); await s.olana(SAYFA_CIZILDI); await bekle(500); await farkli('duzeltilmis.pdf');
  bak('düzeltilen yazı diskte, Times New Roman ile', py(`import pymupdf,sys;d=pymupdf.open(sys.argv[1]);t=d[0].get_text().replace(chr(10),'');print('yield' in t,any('TimesNewRoman' in f[3] for f in d[0].get_fonts()),all(h in t for h in 'ışr'))`, join(D, 'duzeltilmis.pdf')), 'False True True');
  // Çözüm perdesi: WebView2'de çizim, işaretin dosya yoluyla hatırlanması
  await acil('cozumlu.pdf'); await s.js(`localStorage.removeItem('pafta-takildim')`); await tus('p', 80); await s.olana(`!!document.querySelector('.cozum-ortu')`); await bekle(900);
  const kenar = () => s.js(`document.querySelector('.cozum[data-sayfa="1"] .cozum-kenar').style.top`); for (let i = 0; i < 5; i++) await tus(' ', 32); await bekle(300); const yer = await kenar(); await tus('t', 84); await bekle(200); await s.cek('app-perde.png');
  bak('perde beşinci satırda', parseFloat(yer) > 10 && parseFloat(yer) < 25); await tus('Escape', 27); await acil('ornek.pdf'); await acil('cozumlu.pdf'); await arac('Takıldığım yerler'); await bekle(1200);
  bak('takılınan yere döner', [await kenar(), await s.js(`document.querySelector('.cozum-serit strong').innerText`)], [yer, 'Takıldığın 1/1']); await s.js(`localStorage.removeItem('pafta-takildim')`); await tus('Escape', 27);
  // İmza, işaretler, gece
  await acil('form.pdf'); await tus('g', 71); await s.dugme('İşaretler'); await bekle(600); await s.cek('app-gece.png'); await tus('g', 71);
  await s.dugme('Sayfalar'); await bekle(900); await s.cek('app-sayfalar.png'); await tus('i', 73); await bekle(500); await s.cek('app-imza.png'); bak('İ imza penceresi', await s.js(`document.querySelector('.pencere strong')?.innerText`), 'İmzala');
} catch (e) { hata++; console.log('HATA ', e.message, '| bildirim:', await bildirim().catch(() => '')); await s.cek('app-hata.png').catch(() => {}); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.cmd('Browser.close').catch(() => {}); await bekle(300); p.kill(); process.exit(hata ? 1 : 0);
