// Büyük kitapta hız: ilk sayfa, uzağa atlama, kaydırma, arama.  node tools/hiz.mjs [cdp-portu]
import { edge, baglan, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const port = process.argv[2];
const s = port ? await baglan(+port) : await edge();
const sonuc = {};
if (!port) await s.git('http://localhost:1427/?dosya=buyuk-kitap.pdf');
const t1 = await s.olana(SAYFA_CIZILDI);
const m = await s.js(`Object.fromEntries(performance.getEntriesByType('mark').map(x=>[x.name,x.startTime]))`);
sonuc['dosya okuma ms'] = Math.round(m['pafta-okundu'] - m['pafta-ac']);
sonuc['ilk sayfa ms (basıştan)'] = Math.round(t1 - m['pafta-ac']);
sonuc['açılan sayfa'] = await s.js(`document.querySelector('.sayfa input').value`);
await bekle(500);
const atla = async (n) => {
  await s.js(`document.querySelector('.sayfa input').focus();window.__eski=new Set([...document.querySelectorAll('.sahne img')].map(x=>x.src))`);
  await s.cmd('Input.insertText', { text: String(n) });
  const olc = s.js(`(async()=>{const t=performance.now();while(performance.now()-t<8000){await new Promise(requestAnimationFrame);const c=[...document.querySelectorAll('.sahne img')].find(x=>{const r=x.getBoundingClientRect();return !__eski.has(x.src)&&x.complete&&x.naturalWidth&&r.height>200&&r.top<700&&r.bottom>60});if(c&&document.querySelector('.sayfa input').value==='${n}'&&document.activeElement.tagName!=='INPUT')return Math.round(performance.now()-t)}return -1})()`);
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  return olc;
};
for (const n of [600, 820, 41, 333]) sonuc[`${n}. sayfaya atlama ms`] = await atla(n);
await bekle(400);
await s.js(`window.__k=[];(()=>{let a=performance.now();const f=(t)=>{__k.push(t-a);a=t;window.__r=requestAnimationFrame(f)};__r=requestAnimationFrame(f)})()`);
for (let i = 0; i < 150; i++) { s.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: 120 }); await bekle(16); }
await bekle(300);
const k = (await s.js(`cancelAnimationFrame(__r),__k`)).slice(2).sort((a, b) => a - b);
sonuc['kaydırma kare ms (orta / %99 / en kötü)'] = [k[k.length >> 1], k[Math.floor(k.length * .99)], k.at(-1)].map((x) => +x.toFixed(1)).join(' / ');
await s.dugme('Ara');
await bekle(200);
const t = Date.now();
await s.cmd('Input.insertText', { text: 'ARANAN0815' });
await s.olana(`/^1\\/1$/.test(document.querySelector('.arama span').innerText)`, 45000);
sonuc['820 sayfada arama ms'] = Date.now() - t;
sonuc['js yığını MB'] = await s.js(`Math.round(performance.memory.usedJSHeapSize/1e6)`);
sonuc.hata = s.hatalar;
await s.cek('hiz.png');
console.log(JSON.stringify(sonuc, null, 1));
port ? process.exit() : await s.kapat();
