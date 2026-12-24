// Koruma: karartma sızdırmıyor mu (ham bayt ve açılmış akışlar), kişisel bilgi bulma, parola koyma ve kaldırma.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';

const yol = (ad) => new URL(ad, CIKTI).pathname.slice(1);
const py = (kod, ...a) => {
  const r = spawnSync('python', ['-', ...a], { input: kod, encoding: 'utf-8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.status) throw new Error(r.stderr);
  return r.stdout.trim();
};

// Gizli sözcükler her olası yerde; 2. sayfa temiz kalmalı; 3. sayfada motorun silemediği desen var.
py(String.raw`
import pymupdf, pypdf, io, sys
from pypdf.generic import *
from PIL import Image, ImageDraw
A=r"C:\Windows\Fonts\arial.ttf"; out=sys.argv[1]
def resim(mod,dolgu):
    im=Image.new('RGB',(300,100),'white'); d=ImageDraw.Draw(im)
    for x in range(0,300,14): d.rectangle([x,0,x+6,100],fill=dolgu)
    s=io.BytesIO(); im.save(s,mod); return s.getvalue()
s=pymupdf.open(); q=s.new_page(width=300,height=30); q.insert_text((2,20),"GIZLIFORMXOBJ",fontsize=14)
d=pymupdf.open(); p=d.new_page(); p.insert_font("tr",A)
def yaz(y,t,**k): p.insert_text((60,y),t,fontname="tr",fontsize=13,**k)
yaz(70,"Ad: Gizliadsoyadoğlu")
yaz(95,"T.C. 10000000146 sahte 12345678901")
yaz(120,"Telefon 0 (532) 123 45 67")
yaz(145,"E-posta gizli.kisi@ornek.com")
yaz(170,"IBAN TR33 0006 1005 1978 6457 8413 26")
yaz(195,"Kart 4111 1111 1111 1111")
yaz(220,"GIZLIGORUNMEZ",render_mode=3)
p.show_pdf_page(pymupdf.Rect(60,240,360,270),s,0)
p.insert_image(pymupdf.Rect(60,290,360,390),stream=resim('PNG',(200,20,20)))
p.insert_text((60,800),"Bu satır kalacak",fontname="tr",fontsize=13)
w=pymupdf.Widget(); w.field_name="ad"; w.field_type=pymupdf.PDF_WIDGET_TYPE_TEXT; w.rect=pymupdf.Rect(60,410,360,432); w.field_value="GIZLIFORMDEGERI"; p.add_widget(w)
p.add_freetext_annot(pymupdf.Rect(60,445,360,470),"GIZLIYORUM")
p.insert_link({'kind':pymupdf.LINK_URI,'from':pymupdf.Rect(110,134,300,150),'uri':'mailto:gizli.kisi@ornek.com'})
p2=d.new_page(); p2.insert_font("tr",A); p2.insert_text((60,70),"İkinci sayfa temiz kalacak",fontname="tr",fontsize=13)
p2.insert_image(pymupdf.Rect(60,100,360,200),stream=resim('JPEG',(20,90,20)))
p3=d.new_page(); p3.insert_font("tr",A); p3.insert_text((60,70),"Desenli sayfa",fontname="tr",fontsize=13)
d.set_toc([[1,"Gizliadsoyadoğlu dosyası",1],[1,"Temiz bölüm",2]])
d.set_metadata({'title':'Gizliadsoyadoğlu raporu','author':'gizli.kisi@ornek.com'})
d.set_xml_metadata('<x:xmpmeta xmlns:x="adobe:ns:meta/"><d>10000000146 GIZLIXMP</d></x:xmpmeta>')
d.embfile_add("ek.txt",b"GIZLIEK 10000000146")
d.save(out,deflate=True); d.close()
# Ortak kaynak sözlüğü ve desen
w=pypdf.PdfWriter(clone_from=out)
def akis(veri,d):
    st=DecodedStreamObject(); st.set_data(veri); st.update(d); return w._add_object(st)
font=w._add_object(DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica')}))
n=lambda *a:ArrayObject([NumberObject(x) for x in a])
pat=akis(b"BT /F1 9 Tf 2 2 Td (GIZLIDESEN) Tj ET",{NameObject('/PatternType'):NumberObject(1),NameObject('/PaintType'):NumberObject(1),NameObject('/TilingType'):NumberObject(1),NameObject('/BBox'):n(0,0,80,14),NameObject('/XStep'):NumberObject(80),NameObject('/YStep'):NumberObject(14),NameObject('/Resources'):DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):font})})})
pg=w.pages[2]; res=pg['/Resources'].get_object()
res[NameObject('/Pattern')]=DictionaryObject({NameObject('/P1'):pat})
ek=akis(b"q /Pattern cs /P1 scn 60 640 300 60 re f Q",{})
c=pg.raw_get('/Contents'); c=list(c.get_object()) if isinstance(c.get_object(),ArrayObject) else [c]
pg[NameObject('/Contents')]=ArrayObject(c+[ek])
p2=w.pages[1]; X=p2['/Resources'].get_object()['/XObject'].get_object()
for k in list(X.keys()):
    X[NameObject(k+'b')]=X.raw_get(k); del X[k]
    for c_ in p2['/Contents'].get_object() if isinstance(p2['/Contents'].get_object(),ArrayObject) else [p2.raw_get('/Contents')]:
        o_=c_.get_object(); o_.set_data(o_.get_data().replace((k+' Do').encode(),(k+'b Do').encode()))
ortak=DictionaryObject()
for s_ in w.pages[:2]:
    for k,v in s_['/Resources'].get_object().get('/XObject',{}).items():
        assert k not in ortak or ortak.raw_get(k)==v, k
        ortak[NameObject(k)]=v
for s_ in w.pages[:2]:
    r=DictionaryObject(s_['/Resources'].get_object()); r[NameObject('/XObject')]=ortak; s_[NameObject('/Resources')]=r
w.write(out)
# önceki sürüm: yorum eklenip sonra silinir, artımlı kayıt eskisini dosyada tutar
d=pymupdf.open(out); d[1].add_freetext_annot(pymupdf.Rect(60,240,300,270),"GIZLIESKISURUM"); d.saveIncr(); d.close()
d=pymupdf.open(out); pg=d[1]
for a in list(pg.annots()): pg.delete_annot(a)
d.saveIncr(); d.close()
`, yol('gizli.pdf'));

/** Dosyada ve açılmış her akışta, her kodlamada aranır. */
const ARA = String.raw`
import pymupdf, sys, json
pymupdf.TOOLS.mupdf_display_errors(False)
p=sys.argv[1]; pw=sys.argv[2]; kelimeler=json.loads(sys.argv[3])
raw=open(p,'rb').read(); d=pymupdf.open(p)
if d.needs_pass: assert d.authenticate(pw)
import re, zlib
blob=[raw]
# önceki sürümlerin sıkıştırılmış akışları da açılır
for m in re.finditer(rb'stream\r?\n(.*?)endstream', raw, re.S):
    try: blob.append(zlib.decompressobj().decompress(m.group(1)))
    except zlib.error: pass
assert not d.is_repaired
def nesne(x):
    try: return d.xref_object(x,compressed=True)
    except RuntimeError: return ''
for x in range(1,d.xref_length()):
    o=nesne(x); blob.append(o.encode('utf-8','replace'))
    if d.xref_is_stream(x): blob.append(d.xref_stream(x) or b'')
for i,pg in enumerate(d): blob.append(pg.get_text().encode())
blob.append(json.dumps([d.metadata,d.get_toc(),d.get_xml_metadata()],ensure_ascii=False).encode())
B=b'\n'.join(blob).replace(chr(160).encode(),b' '); U=B.upper()
bulunan=[]
for k in kelimeler:
    for e in ('utf-8','utf-16-be','cp1254'):
        v=k.encode(e)
        if v in B or v.hex().upper().encode() in U: bulunan.append(k+' '+e); break
def duz(pix): return len(set(pix.samples))
kalan=[]
for x in range(1,d.xref_length()):
    if '/Image' in nesne(x):
        pm=pymupdf.Pixmap(d,x)
        renk={pm.pixel(i,j)[:3] for i in range(0,pm.width,3) for j in range(0,pm.height,7)}
        if any(r>150 and g<80 for r,g,b in [(c+(0,0))[:3] for c in renk]): kalan.append('kirmizi resim %d'%x)
print(json.dumps({'bulunan':bulunan,'resim':kalan,'eof':raw.count(b'%%EOF'),'sayfa':d.page_count,
 'metin':[pg.get_text() for pg in d],'toc':d.get_toc(),'meta':d.metadata.get('title',''),'ek':d.embfile_count(),'alan':[w.field_value for pg in d for w in pg.widgets()],'parolali':bool(d.needs_pass)},ensure_ascii=False))
`;

const s = await edge({ en: 1280, boy: 900 });
let hata = 0;
const bak = (ad, v, b = true) => {
  const ok = JSON.stringify(v) === JSON.stringify(b);
  if (!ok) hata++;
  console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`);
};
const tus = async (key, vk, modifiers = 0) => {
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' && type === 'keyDown' ? { text: '\r' } : {}) });
  await bekle(150);
};
const metin = (q) => s.js(`document.querySelector(${JSON.stringify(q)})?.innerText ?? ''`);
const olana = (q, ms) => s.olana(`!!(${q})`, ms);
const arac = async (ad) => {
  await s.dugme('Araçlar');
  await bekle(150);
  const k = await s.js(`(()=>{const b=[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await s.tikla(...k);
  await bekle(200);
};
const tikla = async (q) => {
  const k = await s.js(`(()=>{const b=document.querySelector(${JSON.stringify(q)});b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
  await s.tikla(...k);
  await bekle(80);
};
const yazdir = async (q, t) => {
  await tikla(q);
  await s.cmd('Input.insertText', { text: t });
  await bekle(80);
};
const ac = async (dosya) => {
  await s.git(`http://localhost:1427/?dosya=../out/${dosya}`);
  await s.olana(`document.querySelector('.bekle input') ? 1 : ${SAYFA_CIZILDI}`);
  await bekle(500);
};
/** Kaydet'e basar ve diske yazılacak baytları yakalar. */
const kaydet = async (ad) => {
  await s.js(`globalThis.__blob=null; if(!globalThis.__asil){globalThis.__asil=URL.createObjectURL; URL.createObjectURL=(b)=>{if(b.type==='application/pdf')__blob=b;return __asil.call(URL,b)}; HTMLAnchorElement.prototype.click=function(){}}`);
  await tus('s', 83, 2);
  await olana('__blob');
  const b64 = await s.js(`__blob.arrayBuffer().then(a=>{const u=new Uint8Array(a);let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t)})`);
  writeFileSync(new URL(ad, CIKTI), Buffer.from(b64, 'base64'));
  return yol(ad);
};
const incele = (p, kelimeler, parola = '') => JSON.parse(py(ARA, p, parola, JSON.stringify(kelimeler)));
const sayfaYeri = () => s.js(`(()=>{const r=[...document.querySelectorAll('.sahne img')].map(x=>x.getBoundingClientRect()).filter(r=>r.width>200&&r.bottom>300).sort((a,b)=>a.y-b.y)[0];return [r.x,r.y,r.width/595]})()`);

const GIZLILER = ['Gizliadsoyadoğlu', 'GIZLIADSOYADOĞLU', '10000000146', '123 45 67', 'gizli.kisi@ornek.com', '0006 1005', '4111 1111', 'GIZLIFORMXOBJ', 'GIZLIGORUNMEZ', 'GIZLIFORMDEGERI', 'GIZLIYORUM', 'GIZLIXMP', 'GIZLIEK', 'GIZLIDESEN', 'GIZLIESKISURUM'];

// Motor işçisine gönderilen PDF baytlarını kenara al.
await s.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `const g=Worker.prototype.postMessage;Worker.prototype.postMessage=function(m,...k){const ara=(o,d)=>{if(d>5||!o||typeof o!=='object')return;const u=o instanceof ArrayBuffer?new Uint8Array(o):o instanceof Uint8Array?o:null;if(u){if(u[0]===37&&u[1]===80&&u[2]===68&&u[3]===70)globalThis.__sonPdf=u.slice();return}for(const v of Object.values(o))ara(v,d+1)};ara(m,0);return g.call(this,m,...k)}` });

try {
  const once = incele(yol('gizli.pdf'), GIZLILER);
  bak('örnekte gizli sözcükler var', once.bulunan.length >= 13); console.log('      ', once.bulunan.join(' | '));

  await ac('gizli.pdf');
  await arac('Sayfayı sığdır');
  await bekle(600);

  // Kişisel bilgiyi bul: sağlaması tutmayan 11 hane alınmaz.
  await arac('Kişisel bilgiyi bul');
  await yazdir('.pencere input[type=text]', 'gizliadsoyadoğlu');
  await s.dugme('Belgede ara');
  await olana(`document.querySelector('.koruma-bulgular')`);
  let bulgular = await s.js(`[...document.querySelectorAll('.koruma-bulgular span')].map(x=>x.innerText.replace(/\\u00a0/g,' '))`);
  bak('bulunanlar', bulgular, ['Gizliadsoyadoğlu', '10000000146', '0 (532) 123 45 67', 'gizli.kisi@ornek.com', 'TR33 0006 1005 1978 6457 8413 26', '4111 1111 1111 1111']);
  await s.cek('kisisel-bul.png');
  await s.dugme('6 bulguyu işaretle');
  await olana(`document.querySelector('.karart-serit strong')?.innerText === '6 yer işaretli'`);
  bak('6 yer işaretli', await metin('.karart-serit strong'), '6 yer işaretli');
  for (const k of ['GIZLIGORUNMEZ', 'GIZLIFORMXOBJ']) {
    await arac('Kişisel bilgiyi bul');
    for (let i = 1; i <= 5; i++) await tikla(`.koruma-turler label:nth-child(${i}) input`);
    await yazdir('.pencere input[type=text]', k);
    await tus('Enter', 13);
    await olana(`document.querySelector('.koruma-bulgular')`);
    await s.dugme('1 bulguyu işaretle');
    await bekle(300);
  }
  // R ile kutu: resim, form alanı, yorum
  await tus('r', 82);
  await bekle(300);
  let [x, y, o] = await sayfaYeri();
  const kutu = async (x0, y0, x1, y1) => {
    await s.surukle([[x + x0 * o, y + y0 * o], [x + ((x0 + x1) / 2) * o, y + ((y0 + y1) / 2) * o], [x + x1 * o, y + y1 * o]]);
    await bekle(300);
  };
  await kutu(50, 281, 370, 393);
  await kutu(50, 408, 370, 434);
  await kutu(50, 449, 370, 474);
  await olana(`document.querySelector('.karart-serit strong')?.innerText === '11 yer işaretli'`, 5000).catch(() => {});
  bak('kutularla 11 yer', await metin('.karart-serit strong'), '11 yer işaretli');
  // 3. sayfadaki desen
  await s.js(`document.querySelector('.ust .sayfa input').focus()`);
  await s.cmd('Input.insertText', { text: '3' });
  await tus('Enter', 13);
  await bekle(900);
  [x, y, o] = await sayfaYeri();
  await kutu(50, 130, 220, 210);
  bak('12 yer', await metin('.karart-serit strong'), '12 yer işaretli');
  await s.js(`document.querySelector('.ust .sayfa input').focus()`);
  await s.cmd('Input.insertText', { text: '1' });
  await tus('Enter', 13);
  await bekle(900);
  await s.cek('karart-isaretli.png');

  await s.dugme('Uygula');
  await olana(`document.querySelector('.pencere .dolu:not(:disabled)')`);
  await s.cek('karart-onay.png');
  bak('onay cümlesi', (await metin('.pencere header p')).includes('kalıcı olarak silinir'));
  await s.js(`globalThis.__w=[];const w=console.warn;console.warn=(...a)=>{__w.push(a.map(x=>x?.stack??String(x)).join(' '));w(...a)}`);
  await s.dugme('Kalıcı olarak karart');
  await olana(`[...document.querySelectorAll('.sekme')].some(x=>x.innerText.includes('karartilmis')) || document.querySelector('.pencere .hata[role=alert]')`, 40000);
  await s.olana(SAYFA_CIZILDI);
  await bekle(1200);
  await s.cek('karart-sonuc.png');
  console.log(await s.js(`__w`));
  const bildiri = await metin('.bildirim');
  bak('desenli sayfa resme çevrildiği söylenir', /3\. sayfa resme/.test(bildiri), true);
  console.log('      bildirim:', bildiri);
  const cikan = await kaydet('karartilmis.pdf');
  const r = incele(cikan, GIZLILER);
  bak('gizli hiçbir şey kalmadı', r.bulunan, []);
  bak('resim pikselleri silindi', r.resim, []);
  bak('tek sürüm (artımlı değil)', r.eof, 1);
  bak('belge bilgisi ve ek yok', [r.meta, r.ek, r.alan.length], ['', 0, 0]);
  bak('içindekiler sürüyor, gizli başlık yok', r.toc.map((t) => t[1]), ['Karartıldı', 'Temiz bölüm']);
  bak('kalması gereken metin duruyor', r.metin[0].replace(/\s/g, ' ').includes('Bu satır kalacak') && r.metin[0].includes('12345678901') && r.metin[1].replace(/\s/g, ' ').includes('İkinci sayfa temiz kalacak'), true);
  py(`import pymupdf,sys\nd=pymupdf.open(sys.argv[1])\nfor i,p in enumerate(d): p.get_pixmap(dpi=70).save(sys.argv[1][:-4]+'-%d.png'%i)`, cikan);
  bak('özgün belgenin sekmesinde işaret kalmadı', await (async () => {
    await s.js(`[...document.querySelectorAll('.sekme [role=tab]')][0].click()`);
    await bekle(800);
    return s.js(`!document.querySelector('.karart-serit')`);
  })());

  // Parola koy
  await ac('gizli.pdf');
  await arac('Parola koy');
  await yazdir('.pencere label:nth-of-type(1) input', 'deneme-ş1');
  await yazdir('.pencere label:nth-of-type(2) input', 'deneme-ş2');
  await s.dugme('Parolalı kopya oluştur');
  await bekle(300);
  bak('uyuşmayan parola', await metin('.pencere .hata'), 'İki parola aynı değil.');
  await tikla('.pencere label:nth-of-type(2) input');
  await tus('Backspace', 8);
  await s.cmd('Input.insertText', { text: '1' });
  await s.dugme('Parolalı kopya oluştur');
  await olana(`[...document.querySelectorAll('.sekme')].some(x=>x.innerText.includes('parolali'))`);
  await s.olana(SAYFA_CIZILDI);
  await bekle(600);
  // Motora giden son PDF yeni açılan parolalı belgedir. (Kabuk parolalı belgeyi henüz kaydedemiyor.)
  const b64 = await s.js(`(()=>{const u=__sonPdf;let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t)})()`);
  writeFileSync(new URL('parolali.pdf', CIKTI), Buffer.from(b64, 'base64'));
  const parolali = yol('parolali.pdf');
  const sina = String.raw`
import pypdf,sys,json
r=pypdf.PdfReader(sys.argv[1]); e=r.is_encrypted
o={'parolali':e}
if e:
    o['bos']=int(r.decrypt('')); o['yanlis']=int(r.decrypt('yanlis')); o['dogru']=int(r.decrypt(sys.argv[2]))>0
    E=r.trailer['/Encrypt'].get_object(); o['aes']=[E['/V'],E['/R'],E['/Length'],str(E['/CF']['/StdCF']['/CFM'])]
o['metin']='kalacak' in r.pages[0].extract_text()
print(json.dumps(o))`;
  bak('AES-256, parolasız açılmaz', JSON.parse(py(sina, parolali, 'deneme-ş1')), { parolali: true, bos: 0, yanlis: 0, dogru: true, aes: [5, 6, 256, '/AESV3'], metin: true });
  // Parolayı kaldır
  await arac('Parolayı kaldır');
  await olana(`document.querySelector('.pencere .dolu')`);
  await s.dugme('Parolasız kopya oluştur');
  await olana(`[...document.querySelectorAll('.sekme')].some(x=>x.innerText.includes('parolasiz'))`);
  await s.olana(SAYFA_CIZILDI);
  await bekle(500);
  bak('parola kalktı', JSON.parse(py(sina, await kaydet('parolasiz.pdf'), '')), { parolali: false, metin: true });
  await arac('Parolayı kaldır');
  await olana(`/parolalı değil/.test(document.querySelector('.pencere')?.innerText)`);
  bak('parolasız belgede söylenir', await s.js(`!document.querySelector('.pencere .dolu')`));
  await tus('Escape', 27);

  // Sahip parolasıyla kısıtlı belge
  py(`import pypdf,sys\nfrom pypdf.constants import UserAccessPermissions as U\nw=pypdf.PdfWriter(clone_from=sys.argv[1]); w.encrypt('', 'sahip-parolasi', permissions_flag=U.PRINT, algorithm='AES-256'); w.write(sys.argv[2])`, yol('parolasiz.pdf'), yol('kisitli.pdf'));
  await ac('kisitli.pdf');
  await tus('r', 82);
  await bekle(300);
  bak('kısıtlı belgede karartma reddedilir', /kısıtlanmış/.test(await metin('.bildirim')));
  await arac('Parola koy');
  await yazdir('.pencere label:nth-of-type(1) input', 'a');
  await yazdir('.pencere label:nth-of-type(2) input', 'a');
  await s.dugme('Parolalı kopya oluştur');
  await olana(`document.querySelector('.pencere .hata')`);
  bak('kısıt aşılmaz', /kısıtlanmış/.test(await metin('.pencere .hata')));
  await s.dugme('Vazgeç');
  await bekle(200);
  await arac('Parolayı kaldır');
  await olana(`document.querySelector('.pencere input[type=password]')`);
  await yazdir('.pencere input[type=password]', 'yanlis');
  await s.dugme('Parolasız kopya oluştur');
  await olana(`document.querySelector('.pencere .hata')`);
  bak('yanlış sahip parolası', /sahip parolası değil/.test(await metin('.pencere .hata')));
  await tikla('.pencere input[type=password]');
  await s.js(`document.querySelector('.pencere input').select()`);
  await s.cmd('Input.insertText', { text: 'sahip-parolasi' });
  await s.dugme('Parolasız kopya oluştur');
  await olana(`[...document.querySelectorAll('.sekme')].some(x=>x.innerText.includes('parolasiz'))`);
  await s.olana(SAYFA_CIZILDI);
  bak('sahip parolasıyla kalkar', JSON.parse(py(sina, await kaydet('sahipsiz.pdf'), '')), { parolali: false, metin: true });
} catch (e) {
  hata++;
  console.log('HATA ', e.message, await metin('.bildirim'));
  await s.cek('koruma-hata.png');
}
console.log('konsol:', s.hatalar.filter((h) => !/İki parola|kısıtlanmış|sahip parolası/.test(h)), hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat();
process.exit(hata ? 1 : 0);
