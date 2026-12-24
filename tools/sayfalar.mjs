// Sayfalar modülü: panel (gerçek fareyle sürükleme, klavye), işlemler, birleştir, böl, ayıkla. Sonuçlar PyMuPDF/pypdf ile denetlenir.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { edge, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';

const KLASOR = fileURLToPath(CIKTI);
// Kütüphaneleri yüklemek saniyeler sürüyor; tek Python süreci açık tutulup kod satır satır gönderilir.
const python = spawn('python', ['-X', 'utf8', '-u', '-c', `
import sys,json,io,contextlib,pymupdf,pypdf
from PIL import Image,ImageOps
d=${JSON.stringify(KLASOR)}
for l in sys.stdin:
    _tampon=io.StringIO()
    try:
        with contextlib.redirect_stdout(_tampon): exec(json.loads(l),globals())
        y={"c":json.loads(_tampon.getvalue())}
    except Exception as e: y={"hata":repr(e)}
    print(json.dumps(y),flush=True)
`], { stdio: ['pipe', 'pipe', 'inherit'] });
const satirlar = createInterface({ input: python.stdout })[Symbol.asyncIterator]();
const py = async (kod) => {
  python.stdin.write(JSON.stringify(kod) + '\n');
  const y = JSON.parse((await satirlar.next()).value);
  if (y.hata) throw new Error(y.hata);
  return y.c;
};

// Örnekler: metni sayfayı söyleyen 6 sayfa (2'de vurgu, 3'te form alanı), EXIF yönlü 8 fotoğraf, parolalı ve bozuk dosya.
await py(`
x=pymupdf.open()
for i in range(1,7):
    p=x.new_page(width=595,height=842); p.insert_text((60,100),f"SAYFA-{i}",fontsize=60)
q=x[1]; a=q.add_highlight_annot(pymupdf.Rect(60,50,330,115)); a.update()
w=pymupdf.Widget(); w.field_type=pymupdf.PDF_WIDGET_TYPE_TEXT; w.field_name="ad"; w.rect=pymupdf.Rect(60,200,360,230); w.field_value="Şule Iğdır"; q=x[2]; q.add_widget(w)
x.save(d+"sira.pdf")
x.save(d+"sifreli.pdf",encryption=pymupdf.PDF_ENCRYPT_AES_256,user_pw="abc",owner_pw="abc")
open(d+"bozuk.pdf","wb").write(b"bu bir pdf degil")
im=Image.new("RGB",(400,240))
for k,c in enumerate([(220,0,0),(0,180,0),(0,0,220),(230,230,0)]): im.paste(c,((k%2)*200,(k//2)*120,(k%2)*200+200,(k//2)*120+120))
for y in range(1,9):
    e=Image.Exif(); e[274]=y; im.save(d+f"yon{y}.jpg",exif=e,quality=95)
Image.new("RGBA",(300,500),(0,120,200,255)).save(d+"dik.png")
print(1)`);

const s = await edge({ boy: 1240 });
let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(150); };
const CTRL = 2, ALT = 1, SHIFT = 8;
const oge = (n) => s.js(`(()=>{const e=document.querySelector('.sf-oge[aria-label="Sayfa ${n}"]');if(!e)return null;const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.top,r.bottom]})()`);
const tikla = async (n, modifiers = 0) => {
  const [x, y] = await oge(n);
  for (const type of ['mousePressed', 'mouseReleased']) await s.cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, modifiers });
  await bekle(200);
};
/** Gerçek fareyle: `n`. küçük resmi tutup verilen noktaya götürür. */
const surukle = async (n, hedefY, arada) => {
  const [x, y] = await oge(n);
  const fare = (type, yy, buttons = 1) => s.cmd('Input.dispatchMouseEvent', { type, x, y: yy, button: 'left', buttons, clickCount: 1 });
  await fare('mousePressed', y);
  for (let i = 1; i <= 8; i++) { await fare('mouseMoved', y + ((hedefY - y) * i) / 8); await bekle(12); }
  await arada?.();
  await fare('mouseReleased', hedefY, 0);
  await bekle(500);
};
const secili = () => s.js(`[...document.querySelectorAll('.sf-oge[aria-selected=true]')].map(e=>+e.getAttribute('aria-posinset'))`);
const toplam = () => s.js(`+document.querySelector('.sayfa').innerText.split('/')[1]`);
const B64 = `((v)=>{let t='';for(let i=0;i<v.length;i+=32768)t+=String.fromCharCode.apply(null,v.subarray(i,i+32768));return btoa(t)})`;
/** Ctrl S ile diske gidecek baytları yakalar. */
const kaydet = async (dosya) => {
  await s.js(`globalThis.__kayit=null;if(!globalThis.__yakalandi){__yakalandi=1;const a=URL.createObjectURL;URL.createObjectURL=(b)=>{if(b.type==='application/pdf')__kayit=b;return a.call(URL,b)};const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.download)c.call(this)}}`);
  await tus('s', 83, CTRL);
  await s.olana('!!globalThis.__kayit');
  writeFileSync(new URL(dosya, CIKTI), Buffer.from(await s.js(`__kayit.arrayBuffer().then(b=>${B64}(new Uint8Array(b)))`), 'base64'));
  await bekle(300);
};
const ozet = (dosya, sifre = '') => py(`
x=pymupdf.open(d+${JSON.stringify(dosya)})
if x.needs_pass: x.authenticate(${JSON.stringify(sifre)})
print(json.dumps({"sira":[p.get_text().split("\\n")[0] if p.get_text().startswith("SAYFA") else "-" for p in x],"don":[p.rotation for p in x],"not":[i for i,p in enumerate(x) if list(p.annots())],"alan":[[i,w.field_value] for i,p in enumerate(x) for w in p.widgets()]}))`);
const S = (...n) => n.map((i) => (i ? `SAYFA-${i}` : '-'));
const menu = async (ad) => { await s.dugme('Araçlar'); await bekle(150); await s.dugme(ad); await bekle(400); };
const yazAlana = async (t) => { await s.js(`document.querySelector('.pencere input').focus();document.querySelector('.pencere input').select()`); await s.cmd('Input.insertText', { text: t }); await bekle(150); };
const cikti = async (on) => {
  const l = await s.js(`(globalThis.__cikti??[]).map(x=>[x.ad,${B64}(x.veri)])`);
  return l.map(([ad, veri], i) => (writeFileSync(new URL(`${on}${i}.pdf`, CIKTI), Buffer.from(veri, 'base64')), ad));
};

try {
  await s.git('http://localhost:1427/?dosya=../out/sira.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500);
  await s.dugme('Sayfalar'); await s.olana(`document.querySelectorAll('.sf-resim img, .sf-resim canvas').length>=4`); await bekle(700);
  await s.cek('sayfalar-panel.png');

  // Gerçek fareyle sürükleme
  const ilk = await oge(1);
  await surukle(5, ilk[2] + 4, async () => {
    bak('bırakma çizgisi görünür', await s.js(`!!document.querySelector('.sf-cizgi')`), true);
    await s.cek('sayfalar-surukle.png');
  });
  await kaydet('s1.pdf');
  let o = await ozet('s1.pdf');
  bak('sürükleme dosyaya yazıldı', o.sira, S(5, 1, 2, 3, 4, 6));
  bak('vurgu sayfasıyla gitti', o.not.filter((i) => i !== o.alan[0][0]), [2]);
  bak('form alanı sayfasıyla gitti', o.alan, [[3, 'Şule Iğdır']]);
  await tus('z', 90, CTRL); await bekle(500); await kaydet('s2.pdf');
  bak('Ctrl Z sıralamayı geri alır', (await ozet('s2.pdf')).sira, S(1, 2, 3, 4, 5, 6));

  // Ctrl ile çoklu seçim, birlikte taşıma
  await tikla(1); await tikla(3, CTRL);
  bak('Ctrl ile iki sayfa', await secili(), [1, 3]);
  const d4 = await oge(4);
  await surukle(3, d4[3] - 4);
  await kaydet('s3.pdf');
  bak('çoklu seçim birlikte taşındı', (await ozet('s3.pdf')).sira, S(2, 4, 1, 3, 5, 6));
  await tikla(1); await tikla(3, SHIFT);
  bak('Shift ile aralık', await secili(), [1, 2, 3]);

  // Klavye
  await tikla(1); await tus('ArrowDown', 40, ALT); await bekle(400);
  bak('Alt Aşağı taşır', await secili(), [2]);
  await tus('ArrowDown', 40); bak('ok tuşu sonraki sayfayı seçer', await secili(), [3]);
  await tus('ArrowDown', 40, SHIFT); bak('Shift ok genişletir', await secili(), [3, 4]);
  await tus('Escape', 27); bak('Escape seçimi bırakır', await secili(), []);
  await kaydet('s4.pdf');
  bak('Alt Aşağı dosyada', (await ozet('s4.pdf')).sira, S(4, 2, 1, 3, 5, 6));

  // Döndür, çoğalt, sil, geri al
  await tikla(1); await tikla(2, CTRL); await s.dugme('Sağa döndür'); await bekle(600);
  await tikla(6); await s.dugme('Sola döndür'); await bekle(600);
  await kaydet('s5.pdf');
  bak('döndürme dosyada', (await ozet('s5.pdf')).don, [90, 90, 0, 0, 0, 270]);
  await s.cek('sayfalar-dondur.png');
  await tikla(2); await s.dugme('Çoğalt'); await bekle(700);
  bak('çoğaltınca yedi sayfa, kopya seçili', [await toplam(), await secili()], [7, [3]]);
  await tus('Delete', 46); await bekle(500);
  bak('Delete tuşu siler', await toplam(), 6);
  await tus('z', 90, CTRL); await bekle(600);
  bak('silme geri alınır', await toplam(), 7);
  await kaydet('s6.pdf');
  o = await ozet('s6.pdf');
  bak('kopya sırada, dönüşüyle', [o.sira, o.don.slice(0, 3)], [S(4, 2, 2, 1, 3, 5, 6), [90, 90, 90]]);
  await tus('y', 89, CTRL); await bekle(500); bak('Ctrl Y yineler', await toplam(), 6);

  // Son sayfa silinemez
  await tikla(1); await tus('a', 65, CTRL); await tus('Delete', 46); await bekle(300);
  bak('hepsini silmek engellenir', [await toplam(), await s.js(`document.querySelector('.bildirim').innerText`)], [6, 'Belgede en az bir sayfa kalmalı, son sayfa silinemez.']);

  // Boş sayfa ve dosyadan sayfa
  await tikla(1); await s.dugme('Sayfa ekle'); await s.cek('sayfalar-ekle.png'); await s.dugme('Boş sayfa'); await bekle(700);
  bak('boş sayfa eklendi ve seçili', [await toplam(), await secili()], [7, [2]]);
  await s.js(`globalThis.__secilecek=['/test/out/sira.pdf','/test/out/yon6.jpg']`);
  await s.dugme('Sayfa ekle'); await s.dugme('PDF ya da fotoğraftan'); await s.olana(`+document.querySelector('.sayfa').innerText.split('/')[1]===14`); await bekle(600);
  await kaydet('s7.pdf');
  o = await ozet('s7.pdf');
  bak('dosyadan sayfalar boş sayfanın ardında', o.sira.slice(0, 11), S(4, 0, 1, 2, 3, 4, 5, 6, 0, 2, 1));
  bak('boş sayfa, döndürülmüş komşuyla aynı görünür', await py(`x=pymupdf.open(d+"s7.pdf");print(json.dumps([round(x[1].rect.width),round(x[1].rect.height)]))`), [842, 595]);
  bak('eklenen form alanı alan olarak durur', await py(`r=pypdf.PdfReader(d+"s7.pdf");print(json.dumps(sorted([(k,str(v.get("/V"))) for k,v in r.get_fields().items()])))`), [['ad', 'Şule Iğdır'], ['ad_2', 'Şule Iğdır']]);
  await tus('z', 90, CTRL); await bekle(700); bak('dosyadan ekleme tek adımda geri alınır', await toplam(), 7);
  await tus('z', 90, CTRL); await bekle(500);

  // Aralık yazarak ayıkla (yeni sekme)
  await tikla(1);
  await menu('Sayfa ayıkla');
  bak('pencerede seçili sayfa yazılı', await s.js(`document.querySelector('.pencere input').value`), '1');
  await yazAlana('4, 2'); await s.dugme('Sayfaları ayıkla');
  await s.olana(`document.querySelectorAll('.sekme').length===2`); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await kaydet('a1.pdf');
  o = await ozet('a1.pdf');
  bak('ayıklanan sayfalar yazılan sırada', o.sira, S(3, 2));
  await s.dugme('sira ayıklanan belgesini kapat'); await bekle(600);
  if (await s.js(`!!document.querySelector('[role=alertdialog]')`)) await s.dugme('Kaydetmeden kapat');
  await s.olana(SAYFA_CIZILDI); await bekle(500);
  await s.js(`document.querySelector('[role=tab]').click()`); await bekle(500);
  if (!(await s.js(`!!document.querySelector('.sf-oge')`))) await s.dugme('Sayfalar');
  await s.olana(`!!document.querySelector('.sf-oge')`); await bekle(500);
  bak('özgün belge değişmedi', await toplam(), 6);

  // Şeritten ayıkla
  await tikla(5); await tikla(6, CTRL); await s.dugme('Yeni belgeye ayıkla');
  await s.olana(`document.querySelectorAll('.sekme').length===2`); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await kaydet('a2.pdf');
  bak('şeritten ayıklama', (await ozet('a2.pdf')).sira, S(5, 6));
  await s.js(`document.querySelector('[role=tab]').click()`); await s.olana(SAYFA_CIZILDI); await bekle(500);

  // Böl
  await s.js(`globalThis.__cikti=[]`);
  await menu('Böl'); await yazAlana('4'); await s.cek('sayfalar-bol.png');
  await s.dugme('Parçaları kaydet'); await s.olana(`(globalThis.__cikti??[]).length===2`); await bekle(300);
  bak('her 4 sayfada bir: adlar', await cikti('b'), ['sira 1-4.pdf', 'sira 5-6.pdf']);
  bak('parça içerikleri', [(await ozet('b0.pdf')).sira, (await ozet('b1.pdf')).sira], [S(4, 2, 1, 3), S(5, 6)]);
  await s.js(`globalThis.__cikti=[]`);
  await menu('Böl'); await s.dugme('Verdiğim sayfalardan'); await yazAlana('2, 5');
  await s.dugme('Parçaları kaydet'); await s.olana(`(globalThis.__cikti??[]).length===3`); await bekle(300);
  bak('verilen sayfalardan böl', await cikti('c'), ['sira 1.pdf', 'sira 2-4.pdf', 'sira 5-6.pdf']);

  // Birleştir
  await s.js(`globalThis.__secilecek=['/test/pdf/form.pdf','/test/out/sifreli.pdf','/test/out/dik.png']`);
  await menu('Birleştir'); await s.dugme('Dosya ekle'); await bekle(400);
  bak('listede açık belge ve seçilenler', await s.js(`[...document.querySelectorAll('.bl-liste span')].map(x=>x.innerText)`), ['sira.pdf', 'form.pdf', 'sifreli.pdf', 'dik.png']);
  await s.cek('sayfalar-birlestir.png');
  await s.js(`document.querySelector('.pencere .dolu').click()`); await s.olana(`!!document.querySelector('.pencere .hata')`);
  bak('parolalı dosya adıyla söylenir', await s.js(`document.querySelector('.pencere .hata').innerText`), 'sifreli.pdf parolalı. Parolayı kaldırıp yeniden ekle.');
  await s.dugme('sifreli.pdf: listeden çıkar'); await s.dugme('dik.png: yukarı taşı'); await bekle(200);
  await s.js(`document.querySelector('.pencere .dolu').click()`);
  await s.olana(`document.querySelectorAll('.sekme').length===3`); await s.olana(SAYFA_CIZILDI); await bekle(800);
  await kaydet('m1.pdf');
  o = await ozet('m1.pdf');
  bak('birleşik sıra: açık belge, png, form', o.sira, S(4, 2, 1, 3, 5, 6, 0, 0));
  bak('birleşikte form alanları', await py(`r=pypdf.PdfReader(d+"m1.pdf");print(json.dumps(sorted(r.get_fields())))`), ['ad', 'alan0', 'alan1', 'alan2', 'onay']);

  // Saf birleştir: EXIF yönleri ve bozuk dosya
  const r = await s.js(`(async()=>{const {birlestir}=await import('/src/moduller/sayfalar/birlestir.ts');const k=(a)=>({ad:a,veri:()=>fetch('/test/out/'+a).then(r=>r.arrayBuffer())});
    const v=await birlestir([1,2,3,4,5,6,7,8].map(i=>k('yon'+i+'.jpg')));let h='';try{await birlestir([k('dik.png'),k('bozuk.pdf')])}catch(e){h=e}return [${B64}(v),h]})()`);
  writeFileSync(new URL('yon.pdf', CIKTI), Buffer.from(r[0], 'base64'));
  bak('bozuk dosya adıyla söylenir', r[1], 'bozuk.pdf açılamadı: dosya bozuk ya da PDF, PNG, JPG değil.');
  bak('8 EXIF yönü PIL ile aynı, sayfa yönü fotoğrafa uyar', await py(`
x=pymupdf.open(d+"yon.pdf"); yanlis=[]
ren=lambda c:tuple(round(v/255) for v in c[:3])
for y in range(1,9):
    ref=ImageOps.exif_transpose(Image.open(d+f"yon{y}.jpg")); p=x[y-1]
    k=p.get_image_rects(p.get_images()[0][0])[0]; px=p.get_pixmap()
    ok=(p.rect.width>p.rect.height)==(ref.width>ref.height) and abs(k.width/k.height-ref.width/ref.height)<0.01
    for fx in (.25,.75):
        for fy in (.25,.75):
            ok&=ren(px.pixel(int(k.x0+fx*k.width),int(k.y0+fy*k.height)))==ren(ref.getpixel((int(fx*ref.width),int(fy*ref.height))))
    if not ok: yanlis.append(y)
print(json.dumps(yanlis))`), []);

  // 820 sayfa
  await s.git('http://localhost:1427/?dosya=buyuk-kitap.pdf'); await s.olana(SAYFA_CIZILDI, 40000); await bekle(800);
  let t = Date.now();
  await s.dugme('Sayfalar'); await s.olana(`!!document.querySelector('.sf-resim img, .sf-resim canvas')`);
  console.log('      820 sayfa: ilk küçük resim', Date.now() - t, 'ms');
  bak('yalnız görünenler çizilir', (await s.js(`document.querySelectorAll('.sf-oge').length`)) < 12, true);
  t = Date.now();
  await s.js(`document.querySelector('.sf-liste').scrollTop=1e9`); await s.olana(`!!document.querySelector('.sf-oge[aria-label="Sayfa 820"] :is(img,canvas)')`);
  console.log('      820 sayfa: sona atlayıp çizme', Date.now() - t, 'ms');
  await s.js(`document.querySelector('.sf-liste').scrollTop=0`); await bekle(500);
  // Kenarda bekleyince liste kayar
  const k = await s.js(`document.querySelector('.sf-liste').getBoundingClientRect().bottom`);
  await surukle(1, k - 10, () => bekle(900));
  const kaydi = await s.js(`document.querySelector('.sf-liste').scrollTop`);
  bak('kenarda liste kendiliğinden kayar', kaydi > 200, true);
  await tus('z', 90, CTRL); await bekle(500);
  await s.js(`document.querySelector('.sayfa input').focus()`); await s.cmd('Input.insertText', { text: '400' }); await tus('Enter', 13); await bekle(900);
  bak('bulunulan sayfa listede görünür ve işaretli', await s.js(`(()=>{const e=document.querySelector('.sf-oge[aria-current=page]');const l=document.querySelector('.sf-liste').getBoundingClientRect();return !!e&&e.getAttribute('aria-posinset')==='400'&&e.getBoundingClientRect().top>=l.top-1&&e.getBoundingClientRect().bottom<=l.bottom+1})()`), true);
  await s.js(`document.documentElement.dataset.tema='koyu'`); await bekle(500); await s.cek('sayfalar-koyu.png');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('sayfalar-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat(); python.stdin.end();
process.exit(hata ? 1 : 0);
