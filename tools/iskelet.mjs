// İskelet: araçlar menüsü, gece kâğıdı, okunan içerik belgeyi kayıtlı saydırmaz.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(300); };
try {
  await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(800);
  await s.dugme('Görünüm'); await bekle(300); await s.cek('menu.png');
  bak('menü grupları', (await s.js(`[...document.querySelectorAll('.arac-menusu [role=group]')].map(x=>x.getAttribute('aria-label'))`)).includes('Görünüm'), true);
  await tus('Escape', 27); bak('Escape menüyü kapatır', await s.js(`!document.querySelector('.arac-menusu')`), true);
  await tus('g', 71); await bekle(300); bak('G gece kâğıdı', await s.js(`getComputedStyle(document.querySelector('.kagit')).filter.startsWith('invert')`), true);
  await s.cek('gece.png'); await tus('g', 71); bak('G geri alır', await s.js(`getComputedStyle(document.querySelector('.kagit')).filter`), 'none');
  await tus('i', 73, 2); await s.dugme('İçindekiler'); await bekle(300); bak('panel açılır', await s.js(`!!document.querySelector('aside.panel h2')`), true);
  // Kayıt yarıda hata verirse belge kaydedilmemiş kalmalı
  const r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x,b.y,b.width/595]})()`);
  await tus('k', 75); await s.surukle([[r[0] + 200 * r[2], r[1] + 300 * r[2]], [r[0] + 260 * r[2], r[1] + 330 * r[2]], [r[0] + 320 * r[2], r[1] + 300 * r[2]]]); await bekle(500);
  bak('çizim kaydedilmemiş sayılır', await s.js(`document.querySelectorAll('.sekme i').length`), 1);
  await s.js(`globalThis.__asil=URL.createObjectURL,URL.createObjectURL=(b)=>{if(b.type==='application/pdf')throw 'deneme hatası';return __asil.call(URL,b)}`);
  await tus('s', 83, 2); await bekle(1500);
  bak('kayıt hatası bildirilir', await s.js(`document.querySelector('.bildirim').innerText`), 'deneme hatası');
  bak('hata sonrası hâlâ kaydedilmemiş', await s.js(`document.querySelectorAll('.sekme i').length`), 1);
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('iskelet-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
