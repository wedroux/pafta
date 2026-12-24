// Karartmaya bağımsız saldırı: sır sayfa metninde değil işaretlerin içinde; bir de 90° dönük sayfa. Sonra parolalı belge kaydı.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';
const py = (k) => execFileSync('python', ['-X', 'utf8', '-'], { input: k, encoding: 'utf8', cwd: CIKTI }).trim();
py(String.raw`
import pymupdf as f
d=f.open()
for n in (0,1):
    p=d.new_page(); T='S%d'%n
    p.insert_text((60,80),'Sayfa basligi kalacak',fontsize=14)
    R=lambda y:f.Rect(60,y,300,y+24)
    a=p.add_freetext_annot(R(120),T+'SERBEST',fontsize=14); a.update()
    p.insert_text((62,187),'vurgulu '+T+'VURGU',fontsize=14); a=p.add_highlight_annot(R(170)); a.set_info(content=T+'ACIKLAMA'); a.update()
    a=p.add_text_annot((70,222),T+'NOT'); a.update()
    p.insert_text((62,287),'baglanti',fontsize=14); p.insert_link({'kind':f.LINK_URI,'from':R(270),'uri':'https://ornek.com/'+T+'LINK'})
    w=f.Widget(); w.field_name='alan%d'%n; w.field_type=f.PDF_WIDGET_TYPE_TEXT; w.rect=R(320); w.field_value=T+'FORM'; p.add_widget(w)
    pix=f.Pixmap(f.csRGB,f.IRect(0,0,240,24)); pix.set_rect(pix.irect,(200,220,255)); p.insert_image(R(370),pixmap=pix); p.insert_text((62,387),T+'OCR',fontsize=14,render_mode=3)
    p.insert_text((60,500),'Alt satir kalacak',fontsize=14)
    a=p.add_freetext_annot(f.Rect(60,520,300,544),'kalacak not',fontsize=12); a.update()
d[1].set_rotation(90)
d.save('sizinti.pdf')
d=f.open(); p=d.new_page(); p.insert_text((60,80),'parolali'); d.save('kilitli.pdf',encryption=f.PDF_ENCRYPT_AES_256,user_pw='ab12',owner_pw='ab12')
`);
const ARA = (dosya, pw = '') => JSON.parse(py(String.raw`
import pymupdf as f,json,re
d=f.open('${dosya}')
if d.needs_pass: d.authenticate('${pw}')
ad=['SERBEST','VURGU','ACIKLAMA','NOT','LINK','FORM','OCR']; hepsi=['S%d%s'%(n,a) for n in (0,1) for a in ad]
yer=[open('${dosya}','rb').read()]
for x in range(1,d.xref_length()):
    try: yer.append(d.xref_object(x,compressed=True).encode('utf8','ignore'))
    except RuntimeError: continue
    if d.xref_is_stream(x):
        b=d.xref_stream(x) or b''; yer.append(b)
        yer.append(b''.join(bytes.fromhex(h.decode()) for h in re.findall(rb'<((?:[0-9A-Fa-f]{2})+)>',b)))
        yer.append(b''.join(re.findall(rb'\(((?:[^()\\]|\\.)*)\)',b)))
m=' '.join(p.get_text()+' '.join((a.info.get('content') or '') for a in p.annots())+' '.join(str(w.field_value) for w in p.widgets()) for p in d)
yer.append(m.encode())
b=[h for h in hepsi if any(h.encode() in y or h.encode('utf-16-be') in y or h.encode('utf-16-be').hex().encode() in y.lower() for y in yer)]
print(json.dumps({'sizan':b,'metin':re.sub(r'\s+',' ',m)}))`));
const s = await edge(); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(100); };
const kaydet = async (ad) => {
  await s.js(`globalThis.__blob=null; if(!globalThis.__asil){globalThis.__asil=URL.createObjectURL; URL.createObjectURL=(b)=>{if(b.type==='application/pdf')__blob=b;return __asil.call(URL,b)}; HTMLAnchorElement.prototype.click=function(){}}`);
  await tus('s', 83, 2); await s.olana('!!__blob');
  writeFileSync(new URL(ad, CIKTI), Buffer.from(await s.js(`__blob.arrayBuffer().then(a=>{const u=new Uint8Array(a);let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t)})`), 'base64'));
};
/** Görünen sayfanın yeri; genişlik ekrandaki genişliktir. */
const yer = (w) => s.js(`(()=>{const r=[...document.querySelectorAll('.sahne img')].map(x=>x.getBoundingClientRect()).filter(r=>r.width>200&&r.bottom>300).sort((a,b)=>Math.abs(a.width/a.height-${w}/${w===595?842:595})-Math.abs(b.width/b.height-${w}/${w===595?842:595}))[0];return [r.x,r.y,r.width/${w}]})()`);
const sayfaya = async (n) => { await s.js(`document.querySelector('.ust .sayfa input').focus()`); await s.cmd('Input.insertText', { text: String(n) }); await tus('Enter', 13); await bekle(1000); };
const sigdir = async () => { await s.dugme('Araçlar'); await bekle(200); await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent==='Sayfayı sığdır').click()`); await bekle(900); };
try {
  bak('örnek sırları taşıyor', ARA('sizinti.pdf').sizan.length, 14);
  await s.git('http://localhost:1427/?dosya=../out/sizinti.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500); await sigdir();
  await tus('r', 82); await bekle(300);
  let adet = 0;
  for (const [n, w] of [[1, 595], [2, 842]]) {
    await sayfaya(n); const [x, y, o] = await yer(w);
    for (const u of [120, 170, 220, 270, 320, 370]) {
      let k = [[380, u + 30], [50, u - 6]];
      // 90° saat yönünde dönük: ekrandaki (842 - y, x).
      if (n === 2) k = k.map(([a, b]) => [842 - b, a]);
      await s.surukle([[x + k[0][0] * o, y + k[0][1] * o], [x + ((k[0][0] + k[1][0]) / 2) * o, y + ((k[0][1] + k[1][1]) / 2) * o], [x + k[1][0] * o, y + k[1][1] * o]]); await bekle(350); adet++;
      const g = await s.js(`document.querySelector('.karart-serit strong')?.innerText`); if (g !== `${adet} yer işaretli`) { bak(`sayfa ${n}, kutu ${u}`, g, `${adet} yer işaretli`); adet = parseInt(g) || 0; }
    }
    await s.cek(`sizinti-isaretli-${n}.png`);
  }
  await s.dugme('Uygula'); await s.olana(`!!document.querySelector('.pencere .dolu:not(:disabled)')`); await s.dugme('Kalıcı olarak karart');
  await s.olana(`[...document.querySelectorAll('.sekme')].some(x=>x.innerText.includes('karartilmis')) || !!document.querySelector('.pencere .hata[role=alert]')`, 40000); await s.olana(SAYFA_CIZILDI); await bekle(900);
  console.log('      bildirim:', await s.js(`document.querySelector('.bildirim')?.innerText ?? document.querySelector('.pencere .hata')?.innerText`));
  await s.cek('sizinti-sonuc.png'); await kaydet('sizinti-sonuc.pdf');
  const r = ARA('sizinti-sonuc.pdf'); bak('hiçbir sır kalmadı', r.sizan, []); console.log('      kalan:', r.metin);
  bak('dışarıdakiler duruyor', (r.metin.match(/kalacak/g) ?? []).length, 8);
  await s.git('http://localhost:1427/?dosya=../out/kilitli.pdf'); await s.olana(`!!document.querySelector('.bekle input')`); await s.js(`document.querySelector('.bekle input').focus()`); await s.cmd('Input.insertText', { text: 'ab12' }); await tus('Enter', 13); await s.olana(SAYFA_CIZILDI); await bekle(500);
  await s.dugme('Araçlar'); await bekle(200); await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent==='Sayfayı çoğalt').click()`); await bekle(900);
  await kaydet('kilitli-sonuc.pdf'); await bekle(300);
  bak('parolalı belge kaydedilir', await s.js(`document.querySelector('.bildirim')?.innerText`), 'Kaydedildi');
  bak('parolası ve sayfası yerinde', py(`import pymupdf as f\nd=f.open('kilitli-sonuc.pdf');n=d.needs_pass;print(bool(n),bool(d.authenticate('ab12')),len(d))`), 'True True 2');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('sizinti-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
