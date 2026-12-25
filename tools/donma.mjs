// Donma ölçümü: gerçek uygulamada her işin arayüzü en uzun ne kadar kilitlediği ve sayfanın ne kadar sonra netleştiği.
// node tools/donma.mjs [pdf] [oku,perde,mesgul,isaret] ; PAFTA_EXE başka bir exe'yi dener, GERCEK=1 kullanıcıdaki bayraklarla açar. `isaret` belgeye kaydeder: kopya ver.
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { baglan, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const k = (y) => fileURLToPath(new URL('../' + y, import.meta.url));
const pdf = process.argv[2] ?? k('test/pdf/tarama.pdf');
const port = 9900 + Math.floor(Math.random() * 90);
const p = spawn(process.env.PAFTA_EXE ?? k('src-tauri/target/release/pafta.exe'), [pdf], { stdio: 'ignore', env: { ...process.env, PAFTA_TEST_KIMLIK: 'app.pafta.test', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --enable-precise-memory-info${process.env.GERCEK ? '' : ' --disable-features=CalculateNativeWinOcclusion'}` } });
process.once('exit', () => p.kill());
const s = await baglan(port);
const satirlar = [];
await s.olana(`!!document.querySelector('.kabuk')`);
// Kare aralığı arayüzün kilidini, son resim değişimi sayfanın netleşmesini gösterir.
await s.js(`(()=>{const o=window.__o={ara:0,uzun:0,son:0,bas:0};let a=performance.now();const f=(t)=>{const n=performance.now();o.ara=Math.max(o.ara,n-a);a=n;requestAnimationFrame(f)};requestAnimationFrame(f);
new PerformanceObserver(l=>{for(const e of l.getEntries())o.uzun=Math.max(o.uzun,e.duration)}).observe({entryTypes:['longtask']});
const bak=()=>{o.son=performance.now()};document.addEventListener('load',e=>e.target.tagName==='IMG'&&bak(),true);
new MutationObserver(l=>{for(const m of l)if([...m.addedNodes].some(x=>x.tagName==='CANVAS'||x.tagName==='IMG'))bak()}).observe(document.body,{subtree:true,childList:true})})()`);
const olc = async (ad, is, sinir = 20000) => {
  await s.js(`Object.assign(__o,{ara:0,uzun:0,son:0,bas:performance.now()})`);
  let not = '';
  try { not = (await is()) ?? ''; } catch (h) { not = 'OLMADI: ' + h.message.slice(0, 90); }
  const bitti = await s.js(`performance.now()`);
  // Son resimden sonra 400 ms sessizlik: iş bitti.
  for (const t = Date.now(); Date.now() - t < sinir; await bekle(100)) if (await s.js(`performance.now()-Math.max(__o.son,${bitti})>400`)) break;
  const o = await s.js(`({ara:Math.round(__o.ara),uzun:Math.round(__o.uzun),net:Math.max(0,Math.round(__o.son-${bitti})),mb:Math.round(performance.memory.usedJSHeapSize/1e6),px:Math.max(0,...[...document.querySelectorAll('.sahne img,.sahne canvas')].map(x=>Math.round((x.naturalWidth||x.width)*(x.naturalHeight||x.height)/1e6)))})`);
  satirlar.push({ iş: ad, 'kilit ms': o.ara, 'uzun görev': o.uzun, 'netleşme ms': o.net, 'resim MP': o.px, 'js MB': o.mb, not });
};
const teker = async (n, dy, o = {}) => { for (let i = 0; i < n; i++) { s.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 420, deltaX: 0, deltaY: dy, ...o }); await bekle(16); } };
const yuzde = async (n) => { await s.js(`document.querySelector('.yuzde input').focus()`); await s.cmd('Input.insertText', { text: String(n) }); await s.bas('Enter', 13); };
const bolumler = {
  async oku() {
    await olc('kaydırma', () => teker(60, 120));
    await olc('hızlı kaydırma', () => teker(60, 600));
    await olc('Ctrl teker büyütme', () => teker(20, -120, { modifiers: 2 }));
    await olc('büyükken kaydırma', () => teker(50, 120));
    await olc('Ctrl teker küçültme', () => teker(30, 120, { modifiers: 2 }));
    for (const y of [200, 1000]) await olc(`%${y}`, () => yuzde(y));
    await olc('sığdır', () => s.bas('0', 48, 2));
    await olc('sayfa paneli', () => s.js(`document.querySelector('header.ust button.ikon').click()`));
    await olc('panel açıkken kaydırma', () => teker(50, 300));
    await olc('panel kapat', () => s.js(`document.querySelector('header.ust button.ikon').click()`));
    await olc('gecede kaydırma', async () => { await s.bas('g', 71); await teker(50, 120); });
    await olc('gündüz', () => s.bas('g', 71));
    await olc('arama', async () => { await s.bas('f', 70, 2); await bekle(150); for (const h of 'sayfa') { await s.cmd('Input.insertText', { text: h }); await bekle(90); } await bekle(1200); });
    await olc('aramayı kapat', () => s.bas('Escape', 27));
  },
  async perde() {
    await olc('perde aç', () => s.bas('p', 80));
    await olc('perde ilerlet', async () => { for (let i = 0; i < 10; i++) { await s.bas(' ', 32); await bekle(60); } });
    await olc('perdeyle kaydırma', () => teker(60, 120));
    await olc('perde kapat', () => s.bas('Escape', 27));
    await olc('yazdırma penceresi', async () => { await s.bas('p', 80, 2); await s.olana(`!!document.querySelector('.yazdir .kagit-yuzu image')`, 15000); });
    await olc('yazdırma kapat', () => s.bas('Escape', 27));
  },
  // Motor meşgulken sayfaya atlama, küçültüp dönme, tam ekran.
  async mesgul() {
    const atla = async (n) => { const t = Date.now(); await s.js(`document.querySelector('.sayfa input').focus();window.__eski=new Set([...document.querySelectorAll('.sahne img')].map(x=>x.src))`); await s.cmd('Input.insertText', { text: String(n) }); await s.bas('Enter', 13); const c = await s.js(`(async()=>{const t=performance.now();while(performance.now()-t<20000){await new Promise(requestAnimationFrame);if([...document.querySelectorAll('.sahne img')].some(x=>{const r=x.getBoundingClientRect();return !__eski.has(x.src)&&x.complete&&x.naturalWidth&&r.height>200&&r.top<700&&r.bottom>60}))return true}return false})()`); return `sayfa ${c ? Date.now() - t + ' ms' : 'GELMEDİ'}`; };
    const son = +(await s.js(`document.querySelector('.sayfa').innerText.replace(/\\D/g,'')`)) || 10;
    const y = (o) => Math.max(1, Math.floor(son * o));
    await olc('atla (boşta)', () => atla(y(0.5)));
    await olc('arama başlarken atla', async () => { await s.bas('f', 70, 2); await bekle(150); await s.cmd('Input.insertText', { text: 'a' }); await bekle(120); return atla(y(0.9)); });
    await olc('arama sürerken atla', () => atla(y(0.3)));
    await olc('aramayı kapat', () => s.bas('Escape', 27));
    await olc('perde açıkken atla', async () => { await s.js(`document.activeElement?.blur()`); await s.bas('p', 80); return atla(y(0.7)); });
    await olc('perde kapat', () => s.bas('Escape', 27));
    const kol = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Process -Id ${p.pid}).MainWindowHandle`]).toString().trim();
    const goster = (n) => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -Name W -Namespace P -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h,int n);';[void][P.W]::ShowWindow([IntPtr]${kol},${n})`]);
    await olc('tam ekran', () => { goster(3); });
    await olc('tam ekranda kaydırma', () => teker(60, 200));
    await olc('tam ekranda büyütme', () => teker(20, -120, { modifiers: 2 }));
    goster(6); await bekle(8000);
    await olc('küçültüp dönünce', async () => { goster(9); return atla(y(0.2)); });
    await olc('dönünce kaydırma', () => teker(40, 200));
  },
  // Kaydeder: yalnız geçici kopyayla çalıştırılır.
  async isaret() {
    const ciz = (n) => s.surukle(Array.from({ length: 40 }, (_, i) => [420 + i * 6, 200 + (n % 10) * 45 + Math.sin(i / 3) * 14]));
    await olc('metin seçme', () => s.surukle(Array.from({ length: 50 }, (_, i) => [420 + i * 6, 250 + i * 5])));
    await olc('seçimi vurgula', () => s.bas('v', 86));
    await olc('vurgu aracıyla', async () => { await s.js(`document.querySelector('.araclar [title^="Vurgula"]').click()`); await s.surukle(Array.from({ length: 40 }, (_, i) => [400 + i * 7, 420])); });
    await olc('kalem 1 çizgi', async () => { await s.js(`document.querySelector('.araclar [title^="Kalem"]').click()`); await ciz(0); });
    await olc('kalem 20 çizgi', async () => { for (let i = 0; i < 20; i++) await ciz(i); });
    await olc('kalem 21. çizgi', () => ciz(5));
    await olc('geri al x5', async () => { for (let i = 0; i < 5; i++) { await s.bas('z', 90, 2); await bekle(60); } });
    await olc('işaretler paneli', () => s.js(`document.querySelector('header.ust button[aria-label="İşaretler"]').click()`));
    await olc('panelle çizgi', () => ciz(3));
    await olc('kaydet', async () => { await s.bas('s', 83, 2); await s.olana(`/Kaydedildi/.test(document.querySelector('.bildirim').innerText)`, 60000); });
    await olc('işaretliyken kaydırma', async () => { await s.bas('Escape', 27); await teker(60, 200); });
    await olc('boşta 6 sn', () => bekle(6000));
  },
};
try {
  await olc('açılış', () => s.olana(SAYFA_CIZILDI, 60000).then(() => {}));
  const dpr = await s.js(`[devicePixelRatio,innerWidth,innerHeight].join(' ')`);
  for (const b of (process.argv[3] ?? 'oku,perde').split(',')) await bolumler[b]();
  console.log(pdf.split(/[\\/]/).at(-1), '| ekran', dpr);
  for (const x of satirlar) console.log(x.iş.padEnd(26), Object.entries(x).slice(1).map(([a, b]) => b === '' ? '' : `${a} ${b}`).join(' | '));
  if (s.hatalar.length) console.log('hatalar', s.hatalar.slice(0, 5));
} catch (h) { console.log(satirlar, 'DURDU', h); }
process.exit();
