// Açılış kartları: imzala, birleştir, sayfaları düzenle; yeni belge kapatılırken sorulur.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const kart = async (ad) => { const k = await s.js(`(()=>{const b=[...document.querySelectorAll('.isler button')].find(b=>b.querySelector('strong').innerText===${JSON.stringify(ad)});const r=b.getBoundingClientRect();return [r.x+40,r.y+40]})()`); await s.tikla(...k); };
const sekme = () => s.js(`document.querySelector('.sekme[data-secili=true]')?.innerText.trim()`);
const evde = async () => { await s.dugme('Açılış'); await s.olana(`!!document.querySelector('.isler')`); };
try {
  await s.git('http://localhost:1427/'); await s.olana(`!!document.querySelector('.isler')`); await bekle(300);
  await s.js(`globalThis.__secilecek=['/test/pdf/form.pdf']`); await kart('İmzala');
  await s.olana(`document.querySelector('.pencere strong')?.innerText==='İmzala'`); bak('İmzala kartı', await sekme(), 'form');
  await s.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', windowsVirtualKeyCode: 27 }); await bekle(200);
  bak('Escape pencereyi kapatır', await s.js(`!document.querySelector('.pencere')`), true);
  await evde(); await s.js(`globalThis.__secilecek=['/test/pdf/tablet.pdf']`); await kart('Sayfaları düzenle');
  await s.olana(`!!document.querySelector('[data-panel=sayfalar] .sf-oge')`); await bekle(700); bak('Sayfalar paneli', await sekme(), 'tablet'); await s.cek('acilis-sayfalar.png');
  await evde(); await s.js(`globalThis.__secilecek=['/test/pdf/tablet.pdf','/test/pdf/form.pdf']`); await kart('Birleştir');
  await s.olana(`document.querySelectorAll('.bl-liste li').length===2`); await s.cek('acilis-birlestir.png');
  await s.js(`document.querySelector('.pencere .dolu').click()`); await s.olana(`document.querySelector('.sekme[data-secili=true]')?.innerText.includes('birleşik')`); await s.olana(SAYFA_CIZILDI); await bekle(400);
  bak('birleşen kaydedilmemiş belge', await s.js(`document.querySelectorAll('.sekme[data-secili=true] i').length`), 1);
  await s.dugme('tablet birleşik belgesini kapat'); await bekle(400);
  bak('yeni belge kapanırken sorar', await s.js(`document.querySelector('[role=alertdialog] strong')?.innerText`), 'tablet birleşik kaydedilmedi');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('acilis-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
