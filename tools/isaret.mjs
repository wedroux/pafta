// Gerçek uygulamada: dosyayla aç, vurgula, kalemle çiz, not koy, form doldur, kaydet.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, rmSync, utimesSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { baglan, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';
const kok = new URL('../', import.meta.url);
const exe = fileURLToPath(new URL('src-tauri/target/release/pafta.exe', kok));
const port = 9777;
const ac = (yol) => spawn(exe, [yol], { stdio: 'ignore', env: { ...process.env, PAFTA_TEST_KIMLIK: 'app.pafta.test', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --disable-features=CalculateNativeWinOcclusion` } });
const kopya = (ad, yeni) => { const h = fileURLToPath(new URL(yeni, CIKTI)); copyFileSync(new URL('test/pdf/' + ad, kok), h); return h; };
const yan = fileURLToPath(new URL('Çalışma ğüş (Pafta).pdf', CIKTI)); rmSync(yan, { force: true });
const a = kopya('tablet.pdf', 'Çalışma ğüş.pdf'), f = kopya('form.pdf', 'form-dolu.pdf');
const p = ac(a);
const s = await baglan(port);
const adim = [];
const kaydet = async () => { await s.dugme('Kaydet'); await s.olana(`document.querySelector('.bildirim').innerText`); adim.push('kayıt: ' + await s.js(`document.querySelector('.bildirim').innerText`)); };
try {
  await s.olana(SAYFA_CIZILDI); await s.olana(`document.title.startsWith('Çalışma')`);
  adim.push('dosyayla açıldı, pencere x: ' + await s.js('screenX'));
  const r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x,b.y,b.width/595]})()`);
  const n = (x, y) => [r[0] + x * r[2], r[1] + y * r[2]];
  // Metin seç, balondan vurgula
  await s.surukle([n(65, 95), n(150, 95), n(300, 95), n(400, 95)]); await bekle(300);
  adim.push('seçim balonu: ' + await s.js(`!!document.querySelector('.balon')`));
  await s.cek('app-secim.png');
  await s.js(`[...document.querySelectorAll('.balon button')].find(b=>b.innerText.trim()==='Altını çiz').click()`); await bekle(500);
  // Araçla vurgula
  await s.dugme('Vurgula'); await s.surukle([n(65, 131), n(200, 131), n(350, 131)]); await bekle(400);
  await s.dugme('Kalem'); await s.surukle(Array.from({ length: 40 }, (_, i) => n(100 + i * 5, 330 + 25 * Math.sin(i / 4)))); await bekle(900);
  await s.cek('app-isaret.png');
  await s.dugme('Kalem');
  await kaydet();
  // İkinci dosya: tek pencere kuralı
  ac(f); await s.olana(`document.title.startsWith('form-dolu')`); await s.olana(SAYFA_CIZILDI); await bekle(600);
  adim.push('ikinci dosya aynı pencerede');
  await s.js(`document.querySelector('.sahne input').focus()`); await s.cmd('Input.insertText', { text: 'Şükrü Iğdır Çağ' });
  await s.js(`document.activeElement.blur()`); await bekle(400);
  await s.tikla(...n(168, 268)); await bekle(500);
  await s.cek('app-form.png'); await kaydet();
  // Dosya bu arada başka programda değişti: üstüne yazılmamalı, yanına kopya bırakılmalı
  const once = readFileSync(a); utimesSync(a, new Date(), new Date(Date.now() + 5000));
  await s.js(`document.querySelector('.sekme button').click()`); await s.olana(`document.title.startsWith('Çalışma')`); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await s.dugme('Kalem'); await s.surukle(Array.from({ length: 20 }, (_, i) => n(120 + i * 8, 420))); 
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key: 's', windowsVirtualKeyCode: 83, modifiers: 2 }); await s.olana(`/başka programda/.test(document.querySelector('.bildirim').innerText)`);
  adim.push('dışarıda değişen dosya korundu: ' + (once.equals(readFileSync(a)) && existsSync(yan)));
  adim.push('sekme kopyaya geçti: ' + await s.js(`document.querySelector('.sekme').innerText.trim()`)); await s.cek('app-sekme.png');
} catch (e) { process.exitCode = 1; adim.push('HATA ' + e.message); await s.cek('app-hata.png'); }
console.log(adim.join('\n'), '\nkonsol:', s.hatalar);
await s.cmd('Browser.close').catch(() => {}); await bekle(300); p.kill(); process.exit();
