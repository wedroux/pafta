// Notu yazar yazmaz (gecikmesiz) Ctrl S: son yazılan kaybolmamalı.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); await s.git('http://localhost:1427/?dosya=tarama.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500);
const ctrlS = async () => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key: 's', windowsVirtualKeyCode: 83, modifiers: 2 }); };
await s.js(`window.__indi=null;HTMLAnchorElement.prototype.click=function(){fetch(this.href).then(r=>r.arrayBuffer()).then(b=>{__indi=new TextDecoder('latin1').decode(b)})}`);
await s.dugme('Not'); await s.tikla(700, 300); await s.olana(`!!document.querySelector('.balon textarea')`); await bekle(200);
await s.cmd('Input.insertText', { text: 'SONHARF' }); await ctrlS(); await s.olana(`!!__indi`);
const utf16 = '\\0' + [...'SONHARF'].join('\\0');
console.log('not kaçmadı:', await s.js(`__indi.includes('SONHARF')||__indi.includes('${utf16}')`), 'konsol:', s.hatalar);
await s.dugme('Kalem'); await s.js(`__indi=null`); await s.surukle([[300, 700], [400, 720], [500, 700]]); await ctrlS(); await s.olana(`!!__indi`); console.log('çizgi kaçmadı:', await s.js(`/\\/Ink\\b/.test(__indi)`));
await s.kapat(); process.exit();
