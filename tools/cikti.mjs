// Dışa aktar: biçimler gerçek fare ve klavyeyle üretilir, çıkan dosyalar Python ile açılıp denetlenir.
// Gerekenler: reportlab, PyMuPDF, python-docx, openpyxl, Pillow.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { edge, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';

const KOK = fileURLToPath(new URL('../', import.meta.url));
const OUT = new URL('cikti/', CIKTI);
mkdirSync(OUT, { recursive: true });
const py = (kod) => execFileSync('python', ['-'], { input: kod, cwd: KOK, encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } });

// Örnek belgeler.
py(String.raw`
import io, random, zlib, pymupdf
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image, ImageDraw
for ad, d in (('N','Regular'),('B','Bold')):
    pdfmetrics.registerFont(TTFont(ad, f'public/yazi/LiberationSans-{d}.ttf'))
W,H = 595, 842
c = canvas.Canvas('test/out/cikti/ornek.pdf', pagesize=(W,H))
def yaz(x,y,s,f='N',boy=11): c.setFont(f,boy); c.drawString(x,H-y,s)
def ust(n):
    yaz(56,36,'Makine Mühendisliği Ders Notları 2026','N',9); yaz(290,810,str(n),'N',9)
ust(1)
yaz(56,80,'Isı Transferi ve Akışkanlar','B',22)
for i,s in enumerate(['Bu belge çıktı sınaması için hazırlandı. Şekiller, ölçüler ve ığüşöç harfleri doğru gö-',
    'rünmelidir. İkinci satır paragrafın devamıdır ve aynı paragrafta kalmalıdır, bölün-','memelidir.']): yaz(56,110+i*15,s)
yaz(56,175,'1. Temel kavramlar','B',15)
yaz(56,200,'Aşağıdaki üç yol ile ısı taşınır:')
for i,s in enumerate(['İletim: katı içinde moleküller arası aktarım','Taşınım: akışkan hareketi ile','Işınım: elektromanyetik dalgalarla']):
    yaz(66,218+i*16,'•'); yaz(80,218+i*16,s)
yaz(56,280,'Çözüm adımları şunlardır:')
for i,s in enumerate(['Sistemi çiz','Kabulleri yaz','Denklemi çöz']): yaz(66,298+i*16,f'{i+1}.'); yaz(82,298+i*16,s)
x=56
for s,f in (('Bu satırda ','N'),('kalın sözcük','B'),(' ve ','N'),('italic word','Helvetica-Oblique'),(' bulunur.','N')):
    yaz(x,365,s,f); x+=pdfmetrics.stringWidth(s,f,11)
yaz(56,400,'İki sütunlu bölüm','B',15)
sol=['Sol sütunun ilk satırı burada','başlar ve alt satıra doğru','devam eder. Sütun genişliği','dardır; okuma sırası önce sol','sonra sağ olmalıdır. Sol bitti.']
sag=['Sağ sütun ayrı bir paragraftır','ve sol sütun tamamlandıktan','sonra okunmalıdır. Satırlar','birbirine karışırsa çıktı bozuk','demektir. Sağ sütun bitti.']
for i,(a,b) in enumerate(zip(sol,sag)): yaz(56,425+i*15,a); yaz(320,425+i*15,b)
yaz(56,530,'Sütunlardan sonra gelen tam genişlikte kapanış paragrafı burada yer alır ve en sonda okunur.')
c.showPage(); ust(2)
yaz(56,80,'2. Çizgili tablo','B',15)
xs=[56,200,330,460]
for i in range(5): c.line(xs[0],H-(95+i*20),xs[-1],H-(95+i*20))
for x in xs: c.line(x,H-95,x,H-175)
for i,r in enumerate([['Malzeme','Yoğunluk','İletkenlik'],['Bakır','8933','401'],['Alüminyum','2702','237'],['Çelik','7854','60,5']]):
    for j,h in enumerate(r): yaz(xs[j]+6,109+i*20,h,'B' if i==0 else 'N')
yaz(56,215,'Yukarıdaki tablo oda sıcaklığındaki değerleri gösterir.')
yaz(56,250,'3. Çizgisiz tablo','B',15)
for i,r in enumerate([['Öğrenci','Vize','Final'],['Ayşe','70','85'],['Gökhan','55','90'],['İpek','88','92']]):
    for j,h in enumerate(r): yaz([56,220,340][j],275+i*17,h)
yaz(56,370,'Şekil aşağıdadır.')
im=Image.new('RGB',(300,150),(30,110,200)); ImageDraw.Draw(im).rectangle([0,60,299,89],fill=(240,200,40))
c.drawImage(ImageReader(im),56,H-540,300,150)
yaz(56,570,'Şekilden sonraki paragraf.')
c.showPage(); ust(3)
yaz(56,80,'4. Sonuç','B',15); yaz(56,105,'Son sayfada kısa bir özet bulunur: ğüşıöç ĞÜŞİÖÇ.')
c.showPage(); c.save()

d=pymupdf.open('test/out/cikti/ornek.pdf'); d[0].set_rotation(90); d[0].set_cropbox(pymupdf.Rect(20,20,575,822)); d.select([0]); d.save('test/out/cikti/donuk.pdf')

random.seed(1)
def foto(w,h,mode='RGB'):
    im=Image.frombytes('L',(w//4,h//4),random.randbytes((w//4)*(h//4))).resize((w,h),Image.BICUBIC).convert(mode)
    q=ImageDraw.Draw(im)
    for i in range(0,w,200): q.line([(i,0),(w-i,h)], fill=(200,30,30) if mode!='L' else 40, width=12)
    return im
def b(im,f,**k):
    o=io.BytesIO(); im.save(o,f,**k); return o.getvalue()
d=pymupdf.open(); p=d.new_page()
p.insert_text((56,60),'Küçültme sınaması: yazı keskin kalmalı ğşıİçöü', fontsize=14, fontname='F0', fontfile='public/yazi/LiberationSans-Regular.ttf')
p.insert_image(pymupdf.Rect(56,80,356,305), stream=b(foto(2400,1800),'JPEG',quality=95))
x=p.insert_image(pymupdf.Rect(56,320,356,470), stream=b(foto(1200,600),'PNG'))
# Aynı resmi PNG öngörücüsüyle (Predictor 15) yaz: IDAT akışı PDF'in beklediği biçimin kendisi.
png=b(Image.open(io.BytesIO(pymupdf.Pixmap(d,x).tobytes('png'))).convert('RGB'),'PNG')
i,idat=8,b''
while i<len(png):
    n=int.from_bytes(png[i:i+4],'big')
    if png[i+4:i+8]==b'IDAT': idat+=png[i+8:i+8+n]
    i+=12+n
d.update_stream(x,idat,compress=False); d.xref_set_key(x,'Filter','/FlateDecode')
d.xref_set_key(x,'DecodeParms','<</Predictor 15/Colors 3/BitsPerComponent 8/Columns 1200>>'); d.xref_set_key(x,'ColorSpace','/DeviceRGB')
p.insert_image(pymupdf.Rect(56,490,256,640), stream=b(foto(1200,900,'L'),'JPEG',quality=95))
a=foto(800,600).convert('RGBA'); a.putalpha(128)
p.insert_image(pymupdf.Rect(300,490,500,640), stream=b(a,'PNG'))
d.save('test/out/cikti/resimli.pdf')
`);

const s = await edge();
let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(60); };
const yaz = (text) => s.cmd('Input.insertText', { text });
const PENCERE = `!!document.querySelector('.pencere')`;
const BITTI = `!document.querySelector('.pencere') || !!document.querySelector('.pencere .hata')`;
const sonuc = () => s.js(`document.querySelector('.pencere .hata')?.innerText ?? document.querySelector('.bildirim')?.innerText`);
const ac = async (dosya) => {
  await s.git(`http://localhost:1427/?dosya=${dosya}`);
  await s.olana(SAYFA_CIZILDI);
  await bekle(150);
};
/** Ctrl E, biçim, isteğe bağlı aralık ve dpi, Enter yerine dolu düğme. Çıkan dosyaları diske alır. */
async function aktar(bicim, { aralik, dpi } = {}) {
  await s.js('globalThis.__cikti=[]');
  await tus('e', 69, 2);
  await s.olana(PENCERE);
  await s.dugme(bicim);
  if (aralik) { await s.js(`document.querySelector('.pencere input').focus()`); await yaz(aralik); }
  if (dpi) await s.dugme(dpi);
  await s.dugme(`${bicim} olarak kaydet`);
  await s.olana(BITTI);
  const l = await s.js(`Promise.all(globalThis.__cikti.map(d=>new Promise(r=>{const f=new FileReader();f.onload=()=>r([d.ad,f.result.split(',')[1]]);f.readAsDataURL(new Blob([d.veri]))})))`);
  for (const [ad, v] of l) writeFileSync(new URL(ad, OUT), Buffer.from(v, 'base64'));
  return l.map(([ad]) => ad);
}

const BEKLENEN_MD = `# Isı Transferi ve Akışkanlar

Bu belge çıktı sınaması için hazırlandı. Şekiller, ölçüler ve ığüşöç harfleri doğru görünmelidir. İkinci satır paragrafın devamıdır ve aynı paragrafta kalmalıdır, bölünmemelidir.

## 1. Temel kavramlar

Aşağıdaki üç yol ile ısı taşınır:

- İletim: katı içinde moleküller arası aktarım
- Taşınım: akışkan hareketi ile
- Işınım: elektromanyetik dalgalarla

Çözüm adımları şunlardır:

1. Sistemi çiz
2. Kabulleri yaz
3. Denklemi çöz

Bu satırda **kalın sözcük** ve *italic word* bulunur.

## İki sütunlu bölüm

Sol sütunun ilk satırı burada başlar ve alt satıra doğru devam eder. Sütun genişliği dardır; okuma sırası önce sol sonra sağ olmalıdır. Sol bitti.

Sağ sütun ayrı bir paragraftır ve sol sütun tamamlandıktan sonra okunmalıdır. Satırlar birbirine karışırsa çıktı bozuk demektir. Sağ sütun bitti.

Sütunlardan sonra gelen tam genişlikte kapanış paragrafı burada yer alır ve en sonda okunur.

## 2. Çizgili tablo

| Malzeme | Yoğunluk | İletkenlik |
| --- | --- | --- |
| Bakır | 8933 | 401 |
| Alüminyum | 2702 | 237 |
| Çelik | 7854 | 60,5 |

Yukarıdaki tablo oda sıcaklığındaki değerleri gösterir.

## 3. Çizgisiz tablo

| Öğrenci | Vize | Final |
| --- | --- | --- |
| Ayşe | 70 | 85 |
| Gökhan | 55 | 90 |
| İpek | 88 | 92 |

Şekil aşağıdadır.

![Sayfa 2, resim 1](<ornek-resim-1.png>)

Şekilden sonraki paragraf.

## 4. Sonuç

Son sayfada kısa bir özet bulunur: ğüşıöç ĞÜŞİÖÇ.
`;

try {
  await ac('../out/cikti/ornek.pdf');
  bak('md dosyaları', await aktar('Markdown'), ['ornek.md', 'ornek-resim-1.png']);
  const md = py(`import sys; sys.stdout.write(open('test/out/cikti/ornek.md',encoding='utf-8').read())`).replaceAll('\r', '');
  const [a, b] = [md.split('\n'), BEKLENEN_MD.split('\n')];
  const fark = b.findIndex((x, i) => x !== a[i]);
  bak('md satır satır', fark < 0 && a.length === b.length ? '' : `${fark + 1}: ${a[fark]}`, '');

  await aktar('Word');
  await aktar('Metin');
  await aktar('Excel');
  bak('csv iki tablo', await aktar('CSV'), ['ornek-tablo-1.csv', 'ornek-tablo-2.csv']);
  bak('png üç sayfa', await aktar('PNG'), ['ornek-s1.png', 'ornek-s2.png', 'ornek-s3.png']);
  bak('png tek sayfa 300 dpi', await aktar('PNG', { aralik: '2', dpi: '300 dpi' }), ['ornek-s2.png']);
  const d = JSON.parse(py(String.raw`
import json, docx, openpyxl, warnings
from PIL import Image
warnings.filterwarnings('ignore')
w=docx.Document('test/out/cikti/ornek.docx')
def no(p):
    n=p._p.pPr.numPr if p._p.pPr is not None else None
    return None if n is None else n.numId.val
print(json.dumps(dict(
  basliklar=[[p.style.name,p.text] for p in w.paragraphs if p.style.name.startswith('Heading')],
  liste=[p.text for p in w.paragraphs if no(p) is not None],
  liste_sayisi=len({no(p) for p in w.paragraphs if no(p) is not None}),
  tablolar=[[[c.text for c in r.cells] for r in t.rows] for t in w.tables],
  resim=len(w.inline_shapes), yazi=w.styles.element.xpath('//w:docDefaults//w:rFonts/@w:ascii'),
  kalin=[r.text for p in w.paragraphs for r in p.runs if r.bold], italik=[r.text for p in w.paragraphs for r in p.runs if r.italic],
  txt=open('test/out/cikti/ornek.txt',encoding='utf-8').read(),
  csv=open('test/out/cikti/ornek-tablo-1.csv',encoding='utf-8-sig').read().split('\n'),
  xlsx=[list(map(list,s.values)) for s in openpyxl.load_workbook('test/out/cikti/ornek.xlsx')],
  png=[Image.open('test/out/cikti/ornek-s1.png').size, Image.open('test/out/cikti/ornek-s2.png').size])))`));
  bak('docx başlıkları', d.basliklar.map((x) => x[0] + ' ' + x[1]), ['Heading 1 Isı Transferi ve Akışkanlar', 'Heading 2 1. Temel kavramlar', 'Heading 2 İki sütunlu bölüm', 'Heading 2 2. Çizgili tablo', 'Heading 2 3. Çizgisiz tablo', 'Heading 2 4. Sonuç']);
  bak('docx gerçek liste', [d.liste.length, d.liste_sayisi, d.liste[3]], [6, 2, 'Sistemi çiz']);
  bak('docx tabloları', d.tablolar.map((t) => t[3]), [['Çelik', '7854', '60,5'], ['İpek', '88', '92']]);
  bak('docx resim, yazı tipi, kalın, italik', [d.resim, d.yazi, d.kalin, d.italik], [1, ['Calibri'], ['kalın sözcük'], ['italic word']]);
  bak('txt', d.txt.includes('• Taşınım: akışkan hareketi ile') && d.txt.includes('Alüminyum\t2702\t237') && !d.txt.includes('Ders Notları'));
  bak('csv', d.csv.slice(0, 2), ['Malzeme;Yoğunluk;İletkenlik', 'Bakır;8933;401']);
  bak('xlsx sayılar sayı', [d.xlsx.length, d.xlsx[0][3], d.xlsx[1][3]], [2, ['Çelik', 7854, 60.5], ['İpek', 88, 92]]);
  bak('png boyutları', d.png, [[1240, 1754], [2479, 3508]]);

  // Menüdeki biçim adı pencereyi o biçimle açar.
  await s.dugme('Araçlar');
  await s.olana(`!!document.querySelector('.arac-menusu')`);
  await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.innerText.startsWith('Markdown')).click()`);
  await s.olana(PENCERE);
  bak('menüden Markdown seçili gelir', await s.js(`document.querySelector('.pencere [aria-checked=true]').innerText`), 'Markdown');
  await s.cek('cikti-pencere.png');
  await tus('Escape', 27);
  bak('Escape kapatır', await s.js(PENCERE), false);
  await tus('e', 69, 2); await s.olana(PENCERE);
  await s.js(`document.querySelector('.pencere input').focus()`); await yaz('9'); await tus('Enter', 13); await s.olana(BITTI);
  bak('yanlış aralık', await sonuc(), 'Bu belgede 3 sayfa var.');
  await tus('Escape', 27);

  await ac('../out/cikti/donuk.pdf');
  await aktar('Metin');
  bak('döndürülmüş ve kırpılmış sayfa aynı okunur', py(`t=open('test/out/cikti/donuk.txt',encoding='utf-8').read(); print('Sistemi çiz' in t and t.index('Sol bitti')<t.index('Sağ sütun ayrı'))`).trim(), 'True');
  await aktar('PNG');
  bak('png görünen yönde', py(`from PIL import Image; w,h=Image.open('test/out/cikti/donuk-s1.png').size; print(w>h)`).trim(), 'True');

  await ac('tarama.pdf');
  bak('taranmış sayfada dosya yok', await aktar('Word'), []);
  bak('taranmış uyarısı', await sonuc(), 'Bu sayfalar taranmış, içinde metin yok.');
  await s.cek('cikti-taranmis.png');

  await ac('buyuk-kitap.pdf');
  await s.js('globalThis.__cikti=[]');
  await tus('e', 69, 2); await s.olana(PENCERE); await s.dugme('Markdown');
  await s.js(`globalThis.__ara=0;(()=>{let t=performance.now();setInterval(()=>{const n=performance.now();__ara=Math.max(__ara,n-t);t=n},20)})()`);
  await s.dugme('Markdown olarak kaydet');
  await s.olana(`/Hazırlanıyor, [1-9]\\d*\\/820/.test(document.querySelector('.pencere [role=status]')?.innerText)`);
  await s.cek('cikti-ilerleme.png');
  const donma = await s.js('__ara');
  bak(`820 sayfada arayüz akıyor (en uzun duraklama ${Math.round(donma)} ms)`, donma < 1000);
  await s.dugme('İptal'); await bekle(1200);
  bak('iptal pencereyi kapatır, dosya yazmaz', await s.js(`[!!document.querySelector('.pencere'), __cikti.length]`), [false, 0]);

  const kucult = async (duzey) => {
    await s.dugme('Araçlar'); await s.olana(`!!document.querySelector('.arac-menusu')`);
    await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.innerText.startsWith('Dosyayı küçült')).click()`);
    await s.olana(PENCERE); await s.dugme(duzey); await s.cek('cikti-kucult.png'); await s.dugme('Küçült'); await s.olana(BITTI); await bekle(300);
  };
  await ac('../out/cikti/resimli.pdf');
  await kucult('Orta');
  await s.olana(`document.querySelectorAll('.sekme').length === 2`);
  console.log('     ', await sonuc());
  await s.cek('cikti-kucuk.png');
  await s.js(`globalThis.__asil=URL.createObjectURL,URL.createObjectURL=(b)=>{if(b.type==='application/pdf'){const f=new FileReader();f.onload=()=>globalThis.__pdf=f.result.split(',')[1];f.readAsDataURL(b)}return __asil.call(URL,b)}`);
  await tus('s', 83, 2);
  writeFileSync(new URL('kucuk.pdf', OUT), Buffer.from(await s.olana('globalThis.__pdf'), 'base64'));
  const k = JSON.parse(py(String.raw`
import json, os, pymupdf
from PIL import Image, ImageChops, ImageStat
a,b=[pymupdf.open(f'test/out/cikti/{f}.pdf') for f in ('resimli','kucuk')]
def ciz(d): p=d[0].get_pixmap(dpi=72); return Image.frombytes('RGB',(p.width,p.height),p.samples)
resim=b[0].get_images(full=True)
print(json.dumps(dict(oran=os.path.getsize('test/out/cikti/kucuk.pdf')/os.path.getsize('test/out/cikti/resimli.pdf'),
  yazi=a[0].get_text()==b[0].get_text(), en=[i[2] for i in resim], saydam=sum(1 for i in resim if i[1]),
  fark=max(ImageStat.Stat(ImageChops.difference(ciz(a),ciz(b))).mean))))`));
  bak(`küçüldü (%${Math.round(100 - 100 * k.oran)})`, k.oran < 0.4);
  bak('yazı aynen seçilebilir', k.yazi);
  bak('resimler görünen boya indi, saydam olan durdu', [k.en, k.saydam], [[625, 625, 417, 800], 1]);
  bak(`görünüş korunur (ortalama fark ${k.fark.toFixed(1)})`, k.fark < 8);

  await ac('../out/cikti/kucuk.pdf');
  await kucult('Orta');
  bak('küçülmeyen dosya için yeni belge açılmaz', [(await sonuc()).startsWith('Bu dosya zaten küçük'), await s.js(`document.querySelectorAll('.sekme').length`)], [true, 1]);
  await tus('Escape', 27);
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('cikti-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat();
process.exit(hata ? 1 : 0);
