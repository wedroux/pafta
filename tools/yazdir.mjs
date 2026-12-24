// Yazdırma, gece kâğıdı ve açılıştan iş başlatma.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(300); };
try {
  // Yazıcı penceresi açılmasın; ne basılacağı yakalansın.
  await s.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `window.print=function(){(top.__basilan??=[]).push(location.href.slice(0,5))};if(top===window){const a=URL.createObjectURL;URL.createObjectURL=(b)=>{if(b.type==='application/pdf')b.arrayBuffer().then(x=>{top.__pdf=x.byteLength;top.__pdfBas=new TextDecoder('latin1').decode(x)});return a.call(URL,b)}}` });
  await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await tus('p', 80, 2); bak('Ctrl P penceresi', await s.js(`document.querySelector('.pencere strong')?.innerText`), 'Yazdır');
  await s.cek('yazdir.png');
  await s.cmd('Input.insertText', { text: '9' }); await tus('Enter', 13); await bekle(300);
  bak('olmayan sayfa söylenir', await s.js(`document.querySelector('.hata')?.innerText`), 'Bu belgede 3 sayfa var.');
  await s.js(`document.querySelector('.pencere input').select()`); await s.cmd('Input.insertText', { text: '1-2' }); await tus('Enter', 13);
  await s.olana(`!document.querySelector('.pencere')||document.querySelector('.hata')`, 15000); await bekle(500);
  console.log('basım:', await s.js(`JSON.stringify([window.__basilan,window.__pdf,(window.__pdfBas?.match(/\\/Type\\s*\\/Page\\b/g)??[]).length,document.querySelector('.hata')?.innerText,document.querySelectorAll('iframe').length])`));
  await bekle(900); await tus('g', 71); await bekle(400); bak('yazdırınca kısayollar yaşar', await s.js(`!!document.querySelector('.sahne.gece')`), true); await s.cek('gece2.png');
  await s.dugme('Açılış'); await bekle(300); await s.cek('acilis.png');
  await s.js(`globalThis.__secilecek=['/test/pdf/form.pdf']`); await s.dugme('Yazdır'); await s.olana(`document.querySelector('.pencere strong')?.innerText==='Yazdır'`);
  bak('kısa iş belgeyi açıp başlar', await s.js(`document.querySelector('.sekme[data-secili=true]').innerText.trim()`), 'form');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('yazdir-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
