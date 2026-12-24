// İmza, damga, resim ve form: gerçek fare ve klavyeyle sürülür, kaydedilen PDF PyMuPDF ile denetlenir.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';

const s = await edge(); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(250); };
const yaz = async (t) => { await s.cmd('Input.insertText', { text: t }); await bekle(150); };
const yol = (ad) => fileURLToPath(new URL(ad, CIKTI));
const kutu = (secici) => s.js(`(()=>{const r=document.querySelector(${JSON.stringify(secici)}).getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()`);
/** Sayfa noktasını (punto) ekran noktasına çevirir. */
let sayfa;
const olc = async () => { const [x, y, w] = await s.js(`(()=>{const r=[...document.querySelectorAll('.sahne .kagit')].map(e=>e.getBoundingClientRect()).find(r=>r.width>100);return [r.x,r.y,r.width]})()`); sayfa = (px, py) => [x + (px * w) / 595, y + (py * w) / 595]; };
const koy = async (px, py) => { await s.olana(`!!document.querySelector('.koyma')`); await bekle(400); const k = sayfa(px, py); await s.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: k[0], y: k[1] }); await bekle(200); await s.tikla(...k); await s.olana(`!document.querySelector('.koyma')`); await bekle(500); };
const menu = async (ad) => { await s.dugme('Araçlar'); await bekle(200); await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)}).click()`); await bekle(500); };
const pencere = () => s.js(`document.querySelector('[aria-modal=true]')?.getAttribute('aria-label') ?? null`);
/** Kaydet düğmesinin indirdiği dosyayı yakalar. */
const kaydet = async (ad) => {
  await s.js(`globalThis.__son=null;globalThis.__asil??=URL.createObjectURL;URL.createObjectURL=(b)=>{if(b.type==='application/pdf')globalThis.__son=b;return __asil.call(URL,b)}`);
  await tus('s', 83, 2);
  await s.olana('!!globalThis.__son');
  const b64 = await s.js(`new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(__son)})`);
  writeFileSync(yol(ad), Buffer.from(b64, 'base64'));
};
const py = (kod, ...a) => JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', `import pymupdf as f, json, sys\n${kod}`, ...a], { encoding: 'utf8' }));
const isaretler = (ad) => py(`
d=f.open(sys.argv[1]); p=d[0]; out=[]
for a in [x for x in (p.annots() or []) if x.type[1]=='Stamp']:
    r=a.rect
    # Sayfanın işaretli ve işaretsiz hâli karşılaştırılır. Sayfa nesnesi tek tutulmazsa PyMuPDF çöker.
    var=p.get_pixmap(clip=r, dpi=144).samples; yok=p.get_pixmap(clip=r, dpi=144, annots=False).samples
    fark=[max(abs(var[i+k]-yok[i+k]) for k in range(3)) for i in range(0,len(var),3)]; n=len(fark)
    out.append({'tur':a.type[1],'kutu':[round(r.x0),round(r.y0),round(r.width),round(r.height)],'saydam':round(sum(1 for v in fark if v<8)/n,2),'dolu':round(sum(1 for v in fark if v>100)/n,2)})
p.get_pixmap(dpi=110).save(sys.argv[2])
print(json.dumps(out))`, yol(ad), yol(ad.replace('.pdf', '.png')));

// Örnekler: gölgeli kâğıtta imza fotoğrafı ve saydam zeminli, 2:1 bir resim.
py(`
from PIL import Image, ImageDraw
im=Image.linear_gradient('L').rotate(90).resize((900,500)).point(lambda v: 175+v*70//255).convert('RGB')
ImageDraw.Draw(im).line([(200,300),(260,180),(300,310),(380,220),(420,290),(520,230),(600,300),(720,200)], fill=(40,40,60), width=9)
im.save(sys.argv[1])
r=Image.new('RGBA',(400,200),(0,0,0,0)); d=ImageDraw.Draw(r)
d.ellipse([10,10,390,190], fill=(0,120,90,255)); d.rectangle([180,60,220,140], fill=(255,255,255,255))
r.save(sys.argv[2]); print(1)`, yol('imza-foto.jpg'), yol('logo.png'));

try {
  await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(800);
  await s.js(`localStorage.setItem('pafta-imza','{bozuk')`);
  await menu('Sayfayı sığdır'); await bekle(800);
  await olc();

  // Çizerek imza
  await tus('i', 73); bak('İ kısayolu pencereyi açar', await pencere(), 'İmzala');
  bak('bozuk kayıt yok sayılır', await s.js(`document.querySelectorAll('.imzalar').length`), 0);
  const [cx, cy, cw, ch] = await kutu('.imza-alani canvas');
  const ciz = () => s.surukle(Array.from({ length: 40 }, (_, i) => [cx + cw * (0.15 + i * 0.017), cy + ch * (0.5 + 0.25 * Math.sin(i / 3))]));
  await ciz(); await bekle(200);
  await s.dugme('Baştan'); await bekle(200);
  bak('Baştan temizler', await s.js(`[...document.querySelectorAll('button')].find(b=>b.innerText==='İmzayı ekle').disabled`));
  await ciz(); await s.cek('imza-ciz.png');
  await s.dugme('İmzayı ekle'); await s.olana(`!document.querySelector('[aria-modal=true]')`);
  await tus('Escape', 27); bak('Escape yerleştirmeden vazgeçer', await s.js(`!document.querySelector('.koyma')`));
  bak('imza saklandı', await s.js(`JSON.parse(localStorage.getItem('pafta-imza')).length`), 1);
  await tus('i', 73); await s.dugme('Kayıtlı imza 1 ile imzala');
  await koy(150, 350);
  await s.cek('imza-secili.png');
  bak('konan imza seçili, Sil balonu var', await s.js(`[...document.querySelectorAll('.balon button')].some(b=>b.innerText.trim()==='Sil')`));

  // Taşıma ve boyutlama
  await s.surukle([sayfa(150, 350), sayfa(170, 370), sayfa(200, 400)]); await bekle(600);
  await kaydet('imza-1.pdf');
  const once = isaretler('imza-1.pdf');
  bak('tek Stamp, taşınan yerde', [once.length, once[0].tur, Math.abs(once[0].kutu[0] + once[0].kutu[2] / 2 - 200) < 5, Math.abs(once[0].kutu[1] + once[0].kutu[3] / 2 - 400) < 5], [1, 'Stamp', true, true]);
  bak('zemin saydam', once[0].saydam > 0.6 && once[0].dolu > 0.01);
  await s.tikla(...sayfa(200, 400)); await bekle(400);
  const [kx, ky, kw, kh] = once[0].kutu;
  await s.surukle([sayfa(kx + kw, ky + kh), sayfa(kx + kw + 30, ky + kh + 20), sayfa(kx + kw + 60, ky + kh + 40)]); await bekle(700);
  await s.cek('imza-boyut.png');
  await kaydet('imza-2.pdf');
  const sonra = isaretler('imza-2.pdf');
  bak('boyutlandı', sonra[0].kutu[2] > kw + 20);
  await s.tikla(...sayfa(500, 700)); await bekle(300);

  // Yazarak, mavi
  await tus('i', 73); await s.dugme('Yaz'); await yaz('Örnek İmza Şığ'); await s.dugme('Mavi'); await bekle(400); await s.cek('imza-yaz.png');
  await s.dugme('İmzayı ekle'); await koy(400, 450);

  // Fotoğraftan
  await tus('i', 73); await s.dugme('Fotoğraf'); await bekle(200);
  const { root } = await s.cmd('DOM.getDocument');
  const { nodeId } = await s.cmd('DOM.querySelector', { nodeId: root.nodeId, selector: '.pencere input[type=file]' });
  await s.cmd('DOM.setFileInputFiles', { nodeId, files: [yol('imza-foto.jpg')] });
  await bekle(1500); await s.cek('imza-foto.png');
  await s.dugme('İmzayı ekle'); await koy(150, 520);
  bak('en çok üç imza', await s.js(`JSON.parse(localStorage.getItem('pafta-imza')).length`), 3);
  await tus('i', 73); await bekle(300); await s.cek('imza-kayitli.png');
  await s.dugme('Kayıtlı imza 3 sil'); await bekle(200);
  bak('kayıtlı imza silinir', await s.js(`JSON.parse(localStorage.getItem('pafta-imza')).length`), 2);
  await tus('Escape', 27); bak('Escape pencereyi kapatır', await pencere(), null);

  // Damga
  await tus('d', 68); bak('D damga penceresi', await pencere(), 'Damga');
  await s.dugme('Ödendi'); await bekle(200); await s.cek('damga.png');
  await s.dugme('Damgayı ekle'); await koy(400, 560);
  await tus('d', 68); await yaz('Şişli ığdır İÖ'); await s.dugme('Yeşil'); await s.dugme('Damgayı ekle'); await koy(300, 640);

  // Resim
  await s.js(`globalThis.__secilecek=['/test/out/logo.png']`);
  await menu('Resim ekle'); await koy(300, 740);
  await s.cek('hepsi.png');
  await kaydet('imza-3.pdf');
  const hepsi = isaretler('imza-3.pdf');
  bak('altı Stamp işareti', hepsi.map((a) => a.tur), Array(6).fill('Stamp'));
  const logo = hepsi.at(-1);
  bak('resim yerinde, oranı 2:1, köşesi saydam', [Math.abs(logo.kutu[0] + logo.kutu[2] / 2 - 300) < 3, Math.abs(logo.kutu[2] / logo.kutu[3] - 2) < 0.1, logo.saydam > 0.15], [true, true, true]);
  bak('damga Türkçe metni gerçek yazı', py(`
d=f.open(sys.argv[1]); d.bake(); print(json.dumps([t in d[0].get_text() for t in ['ÖDENDİ','ŞİŞLİ IĞDIR İÖ']]))`, yol('imza-3.pdf')), [true, true]);

  // Geri al
  await tus('z', 90, 2); await bekle(700); await kaydet('imza-4.pdf');
  bak('Ctrl Z son konanı geri alır', isaretler('imza-4.pdf').length, 5);

  // Form
  await s.git('about:blank'); await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(600);
  await menu('Formu temizle'); bak('formsuz belgede kısa cümle', await s.js(`document.querySelector('.pencere header p').innerText`), 'Bu belgede form yok.');
  await tus('Escape', 27);
  await menu('Formu düz sayfaya çevir'); bak('formsuz düzleştirme bildirilir', await s.js(`document.querySelector('.bildirim').innerText`), 'Bu belgede form yok.');

  await s.git('about:blank'); await s.git('http://localhost:1427/?dosya=form.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(1200); await olc();
  const degerler = ['Ayşe Iğdır', 'İzmir Şişli çöğü', 'ğüşıöç ĞÜŞİÖÇ'];
  for (const [i, d] of degerler.entries()) { await s.tikla(...sayfa(200, 131 + 45 * i)); await bekle(400); await yaz(d); }
  await s.tikla(...sayfa(168, 268)); await bekle(400); await s.tikla(...sayfa(500, 600)); await bekle(600);
  await s.cek('form-dolu.png');
  const formDegeri = (ad) => py(`d=f.open(sys.argv[1]); print(json.dumps([w.field_value for p in d for w in p.widgets()]))`, yol(ad));
  await kaydet('form-1.pdf');
  bak('alanlar dolu', formDegeri('form-1.pdf').slice(0, 3), degerler);

  await menu('Formu düz sayfaya çevir'); await s.olana(`document.querySelectorAll('.sekme').length===2`); await s.olana(SAYFA_CIZILDI); await bekle(1500);
  await s.cek('form-duz.png');
  await kaydet('form-duz.pdf');
  const duz = py(`
d=f.open(sys.argv[1]); t=d[0].get_text(); d[0].get_pixmap(dpi=110).save(sys.argv[2])
print(json.dumps([sum(1 for p in d for w in p.widgets()), d.is_form_pdf or 0, t]))`, yol('form-duz.pdf'), yol('form-duz-pdf.png'));
  bak('düz belgede alan yok', duz.slice(0, 2), [0, 0]);
  bak('Türkçe değerler sayfada', degerler.filter((d) => !duz[2].includes(d)), []);

  await s.js(`document.querySelector('.sekme button').click()`); await bekle(1500); await olc();
  await menu('Formu temizle'); await s.cek('form-temizle.png'); await s.dugme('Alanları temizle'); await bekle(900);
  await kaydet('form-2.pdf');
  bak('temizlendi', formDegeri('form-2.pdf'), ['', '', '', 'Off']);
  await tus('z', 90, 2); await bekle(900); await kaydet('form-3.pdf');
  bak('temizleme geri alınır', formDegeri('form-3.pdf').slice(0, 3), degerler);
} catch (e) { hata++; console.log('HATA ', e.message, e.stderr ?? ''); await s.cek('imza-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
