// Aşama 1 arayüzü: elle yüzde, sekmeler, Ctrl K, işaret rengi, kaydedilmemiş belge sorusu.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge();
let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(350); };
const yaz = (text) => s.cmd('Input.insertText', { text });
const YUZDE = `+document.querySelector('.yuzde input').value`;
const EN = `Math.round(Math.max(...[...document.querySelectorAll('.sahne img, .sahne canvas')].map(x=>x.getBoundingClientRect().width)))`;
const elle = async (t) => { await s.js(`document.querySelector('.yuzde input').focus()`); await yaz(t); await tus('Enter', 13); await bekle(500); };
const sekmeler = () => s.js(`[...document.querySelectorAll('.sekme')].map(x=>x.innerText.trim()+(x.dataset.secili==='true'?'*':''))`);
try {
  await s.git('http://localhost:1427/?dosya=tarama.pdf,buyuk-kitap.pdf,tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(800);
  bak('üç sekme', await sekmeler(), ['tarama', 'buyuk-kitap', 'tablet*']);
  await elle('100'); const e100 = await s.js(EN);
  await elle('150'); bak('yüzde 150', await s.js(YUZDE), 150); bak('sayfa 1,5 kat büyüdü', Math.abs((await s.js(EN)) / e100 - 1.5) < 0.02, true);
  await elle('%87,4'); bak('%87,4 kabul', await s.js(YUZDE), 87);
  await elle('9999'); bak('üst sınır', await s.js(YUZDE), 1000);
  await elle('1'); bak('alt sınır', await s.js(YUZDE), 10);
  await elle('120'); await elle('abc'); bak('sayı değilse değişmez', await s.js(YUZDE), 120);
  await s.js(`document.querySelector('.yuzde input').focus()`); await yaz('300'); await tus('Escape', 27); bak('Escape vazgeçer', await s.js(YUZDE), 120);
  await s.cek('yuzde.png');
  await tus('0', 48, 2); bak('Ctrl 0 değiştirir', (await s.js(YUZDE)) !== 120, true);
  await elle('100'); await s.js(`document.querySelector('.sayfa input').focus()`); await yaz('1'); await tus('Enter', 13); await bekle(500);
  // İşaret ve renk
  const r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x,b.y,b.width/595]})()`);
  const n = (x, y) => [r[0] + x * r[2], r[1] + y * r[2]];
  await s.dugme('Vurgula'); await s.surukle([n(65, 131), n(200, 131), n(350, 131)]); await bekle(400); await s.dugme('Vurgula'); await bekle(200);
  await s.tikla(...n(200, 131)); await bekle(500);
  bak('renk düğmeleri', await s.js(`[...document.querySelectorAll('.balon .renk')].map(x=>x.title)`), ['Sarı', 'Yeşil', 'Mavi', 'Pembe']);
  await s.cek('renk.png'); await s.dugme('Yeşil'); await bekle(500); await s.cek('renk-yesil.png');
  bak('kaydedilmedi noktası', await s.js(`document.querySelectorAll('.sekme i').length`), 1);
  // Sekme değiştir, dön
  await tus('Escape', 27); await tus('Tab', 9, 2); await bekle(900); bak('Ctrl Tab ilk sekmeye döner', await sekmeler(), ['tarama*', 'buyuk-kitap', 'tablet']);
  // Ctrl K
  await tus('Tab', 9, 2); await s.olana(SAYFA_CIZILDI); await bekle(500);
  await tus('k', 75, 2); await s.cek('komut.png'); await yaz('412'); await bekle(200); await tus('Enter', 13); await bekle(700);
  bak('Ctrl K ile sayfaya git', await s.js(`document.querySelector('.sayfa input').value`), '412');
  await tus('k', 75, 2); await yaz('iki sayfa'); await bekle(200); await tus('Enter', 13); await bekle(900); await s.cek('iki-sayfa.png');
  await tus('k', 75, 2); await yaz('tek sayfa'); await bekle(200); await tus('Enter', 13); await bekle(500);
  await tus('k', 75, 2); await yaz('ARANAN0700'); await bekle(200); await tus('Enter', 13);
  await s.olana(`/^1\\/1$/.test(document.querySelector('.arama span')?.innerText)`); await bekle(900);
  bak('arama sonucuna gider', await s.js(`document.querySelector('.sayfa input').value`), '700'); await s.cek('arama.png'); await tus('Escape', 27);
  // Kapatma soruları
  await tus('w', 87, 2); bak('değişmemiş belge sormadan kapanır', (await sekmeler()).map((x) => x.replace('*', '')), ['tarama', 'tablet']);
  await s.dugme('tablet belgesini kapat'); await bekle(300); bak('değişmiş belge sorar', await s.js(`document.querySelector('[role=alertdialog] strong')?.innerText`), 'tablet kaydedilmedi');
  await s.cek('soru.png'); await s.dugme('Vazgeç'); await bekle(200); bak('vazgeçince durur', (await sekmeler()).length, 2);
  await s.dugme('tablet belgesini kapat'); await bekle(300); await s.dugme('Kaydetmeden kapat'); await bekle(500); bak('kapanır', (await sekmeler()).length, 1);
  await s.dugme('tarama belgesini kapat'); await bekle(500); bak('son belge kapanınca açılış', await s.js(`!!document.querySelector('.antet')&&!document.querySelector('.sekmeler')`), true);
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('arayuz-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat(); process.exit(hata ? 1 : 0);
