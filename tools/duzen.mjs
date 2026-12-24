// Sayfa düzeni: döndürülmüş ve kaymış kutulu sayfalarda yazı doğru yerde ve yönde mi; belgenin kalanı korunuyor mu.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';

const yol = (ad) => new URL(ad, CIKTI).pathname.slice(1);
const py = (kod, ...a) => {
  const r = spawnSync('python', ['-', ...a], { input: kod, encoding: 'utf-8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });
  if (r.status) throw new Error(r.stderr);
  return r.stdout.trim();
};

py(String.raw`
import pymupdf, sys
from PIL import Image, ImageDraw
A=r"C:\Windows\Fonts\arial.ttf"
d=pymupdf.open()
for i,don in enumerate([0,90,180,270]):
    p=d.new_page(width=400,height=600)
    d.xref_set_key(p.xref,"MediaBox","[50 70 450 670]"); d.xref_set_key(p.xref,"CropBox","[60 90 440 650]")
    p=d.reload_page(p); p.set_rotation(don); p.insert_font("tr",A)
    # ekranda dik görünen metin, ortada
    W,H=p.rect.width,p.rect.height
    p.insert_text(pymupdf.Point(90,H/2)*p.derotation_matrix,f"İçerik {i+1} ğşıİ",fontname="tr",fontsize=18,rotate=don)
p=d[0]
w=pymupdf.Widget(); w.field_name="alan"; w.field_type=pymupdf.PDF_WIDGET_TYPE_TEXT; w.rect=pymupdf.Rect(80,330,260,352); w.field_value="Form değeri"; w.text_fontsize=14; p.add_widget(w)
p.add_highlight_annot(pymupdf.Rect(80,260,200,285))
p.insert_link({'kind':pymupdf.LINK_URI,'from':pymupdf.Rect(80,360,200,380),'uri':'https://ornek.invalid'})
d.set_toc([[1,"Birinci",1],[1,"Üçüncü",3]])
d.save(sys.argv[1])
d.save(sys.argv[3],encryption=pymupdf.PDF_ENCRYPT_AES_256,owner_pw='sahip12',permissions=pymupdf.PDF_PERM_PRINT); d.close()
im=Image.new('RGBA',(200,100),(0,0,0,0)); g=ImageDraw.Draw(im); g.rectangle([10,10,190,90],outline=(20,90,200,255),width=12); g.polygon([(20,80),(100,20),(180,80)],fill=(200,60,30,255)); im.save(sys.argv[2])
`, yol('duzen.pdf'), yol('filigran.png'), yol('duzen-kisitli.pdf'));

/** Ekrandaki (döndürülmüş) koordinatlarda her satır: metin, merkez oranı, yazı yönü. */
const INCELE = String.raw`
import pymupdf, sys, json
d=pymupdf.open(sys.argv[1])
s=[]
for p in d:
    R=p.rect; l=[]
    for b in p.get_text('dict')['blocks']:
        for ln in b.get('lines',[]):
            r=pymupdf.Rect(ln['bbox'])*p.rotation_matrix
            v=pymupdf.Point(ln['dir'])*p.rotation_matrix-pymupdf.Point(0,0)*p.rotation_matrix
            l.append([''.join(x['text'] for x in ln['spans']).replace('\xa0',' '), round((r.x0+r.x1)/2/R.width,2), round((r.y0+r.y1)/2/R.height,2), [round(v.x,2),round(v.y,2)]])
    s.append({'satir':l,'boyut':[round(R.width),round(R.height)],'don':p.rotation,'alan':[w.field_value for w in p.widgets()],'isaret':len(list(p.annots())),'bag':len(p.get_links()),'resim':len(p.get_images())})
print(json.dumps({'sayfa':s,'toc':[t[1] for t in d.get_toc()]},ensure_ascii=False))
for i,p in enumerate(d): p.get_pixmap(dpi=60).save(sys.argv[1][:-4]+'-%d.png'%i)
`;

const s = await edge({ en: 1280, boy: 900 });
let hata = 0;
const bak = (ad, v, b = true) => {
  const ok = JSON.stringify(v) === JSON.stringify(b);
  if (!ok) hata++;
  console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`);
};
const olana = (q, ms) => s.olana(`!!(${q})`, ms);
const merkez = (ifade) => s.js(`(()=>{const b=${ifade};b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const tikla = async (ifade) => {
  await s.tikla(...(await merkez(ifade)));
  await bekle(120);
};
const alan = (ad) => `[...document.querySelectorAll('.pencere .alan')].find(a=>a.firstElementChild.textContent===${JSON.stringify(ad)}).querySelector('input,select')`;
const yazdir = async (ad, t) => {
  await tikla(alan(ad));
  await s.js(`${alan(ad)}.select()`);
  await s.cmd('Input.insertText', { text: t });
  await bekle(80);
};
const secenek = (ad) => tikla(`[...document.querySelectorAll('.pencere [role=radio]')].find(b=>b.textContent===${JSON.stringify(ad)})`);
const onizleme = () => s.olana(`(()=>{const c=document.querySelector('.duzen-onizleme canvas');return c&&c.width>0})()`);

async function arac(ad, dosya = 'duzen.pdf') {
  await s.git(`http://localhost:1427/?dosya=../out/${dosya}`);
  await bekle(300);
  await s.olana(SAYFA_CIZILDI);
  await bekle(500);
  await s.dugme('Araçlar');
  await bekle(150);
  await tikla(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)})`);
  await olana(`document.querySelector('.pencere')`);
}

/** Pencereyi onaylar, yeni belgeyi kaydedip inceler. */
async function sonuc(dugme, ad) {
  await s.js(`globalThis.__blob=null; if(!globalThis.__asil){globalThis.__asil=URL.createObjectURL; URL.createObjectURL=(b)=>{if(b.type==='application/pdf')__blob=b;return __asil.call(URL,b)}; HTMLAnchorElement.prototype.click=function(){}}`);
  await s.dugme(dugme);
  await olana(`document.querySelectorAll('.sekme').length===2 && !document.querySelector('.pencere')`, 30000);
  await s.olana(SAYFA_CIZILDI);
  await bekle(600);
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key: 's', windowsVirtualKeyCode: 83, modifiers: 2 });
  await olana('__blob');
  const b64 = await s.js(`__blob.arrayBuffer().then(a=>{const u=new Uint8Array(a);let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t)})`);
  writeFileSync(new URL(ad, CIKTI), Buffer.from(b64, 'base64'));
  return JSON.parse(py(INCELE, yol(ad)).split('\n')[0]);
}

const satir = (p, re) => p.satir.find((x) => re.test(x[0]));
const korundu = (r) => [r.toc, r.sayfa[0].alan, r.sayfa[0].isaret, r.sayfa[0].bag, r.sayfa.map((p) => p.don)];
const KORUNAN = [['Birinci', 'Üçüncü'], ['Form değeri'], 1, 1, [0, 90, 180, 270]];

await s.cmd('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.__w=[];const w=console.warn;console.warn=(...a)=>{__w.push(a.map(x=>x?.stack??String(x)).join(' '));w(...a)}` });
try {
  // Sayfa numarası: altta ortada ve dik
  await arac('Sayfa numarası ekle');
  await secenek('Sayfa 12');
  await yazdir('Kaçtan başlasın', '5');
  await onizleme();
  await bekle(900);
  await s.cek('numara-pencere.png');
  let r = await sonuc('Numaraları ekle', 'numarali.pdf');
  bak('numaralar altta ortada ve dik (dört döndürme)', r.sayfa.map((p) => { const x = satir(p, /^Sayfa/); return x && [x[0], Math.abs(x[1] - 0.5) < 0.03, x[2] > 0.9, x[3]]; }), [5, 6, 7, 8].map((n) => [`Sayfa ${n}`, true, true, [1, 0]]));
  bak('form, işaret, bağlantı, içindekiler, döndürme korundu', korundu(r), KORUNAN);

  // Üst ve alt bilgi, Türkçe harfler, ilk sayfa atlanmadan aralık
  await arac('Üst ve alt bilgi');
  await yazdir('Üst sol', 'Ğüşİöç {dosya}');
  await yazdir('Üst sağ', '{sayfa}/{toplam}');
  await yazdir('Alt orta', '{tarih}');
  await yazdir('Sayfalar', '2-4');
  await onizleme();
  await bekle(900);
  await s.cek('ustbilgi-pencere.png');
  r = await sonuc('Bilgileri ekle', 'bilgili.pdf');
  bak('1. sayfaya yazılmadı', !!satir(r.sayfa[0], /Ğüş/), false);
  bak('üst sol ve sağ yerinde, Türkçe harfler tam', r.sayfa.slice(1).map((p) => { const a = satir(p, /Ğüş/); const b = satir(p, /\/4$/); return [a?.[0], a[1] < 0.35, a[2] < 0.1, b?.[0], b[1] > 0.85, a[3]]; }), [2, 3, 4].map((n) => ['Ğüşİöç duzen', true, true, `${n}/4`, true, [1, 0]]));

  // Filigran: yazı, eğik, altta
  await arac('Filigran');
  await yazdir('Yazı', 'GİZLİ ĞŞ');
  await secenek('Kırmızı');
  await onizleme();
  await bekle(900);
  await s.cek('filigran-pencere.png');
  r = await sonuc('Filigranı ekle', 'filigranli.pdf');
  bak('filigran ortada, 45 derece yukarı', r.sayfa.map((p) => { const x = satir(p, /^GİZLİ/); return x && [Math.abs(x[1] - 0.5) < 0.08, Math.abs(x[2] - 0.5) < 0.08, x[3]]; }), Array(4).fill([true, true, [0.71, -0.71]]));
  bak('filigranda da korundu', korundu(r), KORUNAN);

  // Filigran: resim
  await arac('Filigran');
  await secenek('Resim');
  await s.js(`globalThis.__secilecek=['/test/out/filigran.png']`);
  await s.dugme('Resim seç (PNG ya da JPG)');
  await onizleme();
  await secenek('Altında');
  await bekle(900);
  await s.cek('filigran-resim.png');
  r = await sonuc('Filigranı ekle', 'filigranresim.pdf');
  bak('resim filigranı her sayfada', r.sayfa.map((p) => p.resim), [1, 1, 1, 1]);

  // Kırp: ekrandaki üstten 30 mm, soldan 20 mm
  await arac('Kırp');
  await yazdir('Üstten (mm)', '30');
  await yazdir('Alttan (mm)', '0');
  await yazdir('Soldan (mm)', '20');
  await yazdir('Sağdan (mm)', '0');
  await onizleme();
  await bekle(900);
  await s.cek('kirp-pencere.png');
  r = await sonuc('Sayfaları kırp', 'kirpik.pdf');
  const mm = 72 / 25.4;
  const once = [[380, 560], [560, 380], [380, 560], [560, 380]];
  bak('kırpma ekrandaki kenarlardan', r.sayfa.map((p) => p.boyut), once.map(([w, h]) => [Math.round(w - 20 * mm), Math.round(h - 30 * mm)]));

  // Geri al
  await arac('Kırp', 'kirpik.pdf');
  await secenek('Geri al');
  r = await sonuc('Kırpmayı geri al', 'tam.pdf');
  bak('geri alınca kutu MediaBox', r.sayfa.map((p) => p.boyut), [[400, 600], [600, 400], [400, 600], [600, 400]]);

  // Boş kenarları bul
  await arac('Kırp');
  await secenek('Boş kenarları bul');
  await onizleme();
  await bekle(900);
  await s.cek('kirp-oto.png');
  r = await sonuc('Sayfaları kırp', 'otokirpik.pdf');
  bak('boş kenarlar gitti, yazı içeride', r.sayfa.map((p, i) => p.boyut[0] < once[i][0] && p.boyut[1] < once[i][1] && p.satir.some((x) => x[0].startsWith('İçerik') && x[1] > 0 && x[1] < 1 && x[2] > 0 && x[2] < 1)), [true, true, true, true]);

  // Yaprak: 2'li yatay ve 4'lü dikey
  await arac('Bir yaprağa birkaç sayfa');
  await onizleme();
  await bekle(1200);
  await s.cek('yaprak-pencere.png');
  r = await sonuc('Yaprakları oluştur', 'yaprak2.pdf');
  bak('2li: 2 yaprak, A4 yatay', r.sayfa.map((p) => p.boyut), [[842, 595], [842, 595]]);
  const dizili = r.sayfa.flatMap((p) => p.satir.filter((x) => x[0].startsWith('İçerik')).sort((a, b) => a[1] - b[1]).map((x) => [x[0], x[3]]));
  bak('sıra ve yön doğru, form değeri görünür', [dizili, r.sayfa[0].satir.some((x) => x[0].includes('Form değeri'))], [[1, 2, 3, 4].map((n) => [`İçerik ${n} ğşıİ`, [1, 0]]), true]);
  await arac('Bir yaprağa birkaç sayfa');
  await secenek('4');
  r = await sonuc('Yaprakları oluştur', 'yaprak4.pdf');
  bak('4lü: 1 yaprak, A4 dikey', r.sayfa.map((p) => [...p.boyut, p.satir.filter((x) => x[0].startsWith('İçerik')).length]), [[595, 842, 4]]);

  // Sahibinin kısıtladığı belge reddedilir
  await arac('Sayfa numarası ekle', 'duzen-kisitli.pdf');
  await s.dugme('Numaraları ekle');
  await olana(`/kısıtlanmış/.test(document.querySelector('.pencere')?.innerText)`);
  bak('kısıtlı belgede yeni belge açılmadı', await s.js(`document.querySelectorAll('.sekme').length`), 1);

  // 820 sayfa: numaralama arayüzü kilitlemeden biter, içindekiler durur
  await arac('Sayfa numarası ekle', '../pdf/buyuk-kitap.pdf');
  await s.js(`globalThis.__bosluk=0;(()=>{let t=performance.now();setInterval(()=>{const n=performance.now();__bosluk=Math.max(__bosluk,n-t);t=n},50)})()`);
  const basla = Date.now();
  await s.dugme('Numaraları ekle');
  await olana(`document.querySelectorAll('.sekme').length===2 && !document.querySelector('.pencere')`, 60000);
  await s.olana(SAYFA_CIZILDI);
  console.log('      820 sayfa numarası:', ((Date.now() - basla) / 1000).toFixed(1), 'sn, en uzun donma', Math.round(await s.js('__bosluk')), 'ms');

  // Koyu temada bir pencere
  await s.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await s.js(`localStorage.clear()`);
  await arac('Filigran');
  await onizleme();
  await bekle(900);
  await s.cek('filigran-koyu.png');
} catch (e) {
  hata++;
  console.log('HATA ', e.message, await s.js('__w.slice(-2)'));
  await s.cek('duzen-hata.png');
}
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat();
process.exit(hata ? 1 : 0);
