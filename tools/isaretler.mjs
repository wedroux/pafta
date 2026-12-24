// İşaretler: yeni araçlar, ayar, panel, yer imi, her yerde vurgula, gömme. Sonuç PyMuPDF ile denetlenir.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { edge, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';

const s = await edge();
let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => {
  const text = key === 'Enter' ? '\r' : key.length === 1 && !modifiers ? key : undefined;
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(text && type === 'keyDown' ? { text } : {}) });
  await bekle(250);
};
const yaz = (text) => s.cmd('Input.insertText', { text });
const bas = async (secici, ms = 350) => { await s.olana(`!!document.querySelector(${JSON.stringify(secici)})`); const [x, y] = await s.js(`(()=>{const r=document.querySelector(${JSON.stringify(secici)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); await s.tikla(x, y); await bekle(ms); };
const balon = (ad) => bas(`.isaret-balonu [aria-label="${ad}"]`);
let r;
const olc = async () => { await bekle(250); r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x,b.y,b.width/595]})()`); };
const n = (x, y) => [r[0] + x * r[2], r[1] + y * r[2]];
const ciz = async (x1, y1, x2, y2) => { await s.surukle([n(x1, y1), n((x1 + x2) / 2, (y1 + y2) / 2), n(x2, y2)]); await bekle(350); };
const sec = async (ad) => { await s.dugme('Şekil'); await bekle(150); await s.js(`[...document.querySelectorAll('.sekil-balonu button')].find(b=>b.querySelector('span').innerText===${JSON.stringify(ad)}).click()`); await bekle(250); };
const satirlar = () => s.js(`[...document.querySelectorAll('.isaret-listesi li > button:first-child')].map(x=>x.innerText.split('\\n').join(' | '))`);
const panel = async (ad) => { await bas(`[aria-label="${ad}"]`, 500); };
const indirmeyiYakala = () => s.js(`window.__indi=null;HTMLAnchorElement.prototype.click=function(){fetch(this.href).then(r=>r.blob()).then(b=>{const o=new FileReader();o.onload=()=>__indi=o.result.split(',')[1];o.readAsDataURL(b)})}`);
const kaydet = async (ad) => {
  await s.js(`__indi=null`); await tus('s', 83, 2);
  const veri = await s.olana(`__indi`);
  const yol = fileURLToPath(new URL(ad, CIKTI));
  writeFileSync(yol, Buffer.from(veri, 'base64'));
  return yol;
};
const py = (kod, ...a) => JSON.parse(execFileSync('python', ['-c', 'import sys,json,pymupdf as f\n' + kod, ...a], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } }));
const ISARETLER = `d=f.open(sys.argv[1]);print(json.dumps([{'tur':a.type[1],'sayfa':p.number,'en':a.border.get('width'),'renk':[round(c,2) for c in (a.colors.get('stroke') or [])],'dolgu':bool(a.colors.get('fill')),'not':a.info.get('content',''),'uc':a.line_ends[1] if a.line_ends else 0} for p in d for a in p.annots()]))`;
const YAZI = 'Türkçe: ğ ş ı İ Ğ Ş ç ö ü Iğdır';

try {
  await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await s.js(`localStorage.removeItem('pafta-isaret')`); await indirmeyiYakala(); await olc();
  const ham = py(ISARETLER, fileURLToPath(new URL('../test/pdf/tablet.pdf', import.meta.url)));

  bak('çubukta beş düğme', await s.js(`[...document.querySelectorAll('.araclar button')].length - 1`), 5);
  await s.dugme('Şekil'); await bekle(200);
  bak('balonda yedi araç', await s.js(`document.querySelectorAll('.sekil-balonu button').length`), 7);
  await tus('Escape', 27); bak('Escape balonu kapatır', await s.js(`!document.querySelector('.sekil-balonu')`));
  // Balon her kenarda ekranın içinde
  for (const [ok, vk] of [['ArrowLeft', 37], ['ArrowRight', 39], ['ArrowUp', 38], ['ArrowDown', 40]]) {
    await s.js(`document.querySelector('.tutamak').focus()`); await tus(ok, vk); await s.js(`document.activeElement.blur()`);
    await s.dugme('Şekil'); await bekle(200); await s.cek(`isaretler-balon-${ok.slice(5).toLowerCase()}.png`);
    bak(`balon içeride (${ok.slice(5)})`, await s.js(`(()=>{const k=document.querySelector('.sekil-balonu').getBoundingClientRect(),c=document.querySelector('.araclar').getBoundingClientRect();return k.left>=0&&k.top>=0&&k.right<=innerWidth&&k.bottom<=innerHeight&&(k.right<=c.left||k.left>=c.right||k.bottom<=c.top||k.top>=c.bottom)})()`));
    await tus('Escape', 27);
  }

  // Metin seçip küçük menüden
  await olc(); await ciz(62, 79, 300, 79);
  bak('seçim menüsü', await s.js(`[...document.querySelectorAll('.metin-balonu button')].map(b=>b.innerText.trim())`), ['Vurgula', 'Altını çiz', 'Üstünü çiz', 'Dalgalı', 'Çevir']);
  await s.cek('isaretler-secim.png'); await s.dugme('Üstünü çiz'); await bekle(300);
  await ciz(62, 103, 300, 103); await s.dugme('Dalgalı'); await bekle(300);
  await ciz(62, 127, 300, 127); await tus('ü', 186); await bekle(300);
  bak('Ü seçime uygular', await s.js(`document.querySelectorAll('.metin-balonu').length`), 0);
  await tus('z', 90, 2); await bekle(300);

  // Metin kutusu
  await tus('m', 77); await s.tikla(...n(80, 240)); await s.olana(`!!document.querySelector('[contenteditable=true]')`); await bekle(300);
  await yaz(YAZI); await bekle(500); await balon('Büyük yazı'); await balon('Mavi');
  await s.tikla(...n(520, 480)); await bekle(400);
  // Ok, çizgi, kutu, daire
  await tus('o', 79); await ciz(80, 318, 250, 350);
  await sec('Çizgi'); await ciz(300, 335, 450, 335);
  await sec('Kutu'); await ciz(80, 360, 250, 430);
  await sec('Daire'); await ciz(300, 360, 450, 430);
  await tus('Escape', 27);
  // Kutuyu seç: kalın, dolu, mavi. Sonraki kutu aynı ayarla çizilir.
  await s.tikla(...n(80, 395)); await bekle(400);
  await balon('Kalın'); await balon('Mavi'); await s.js(`document.querySelector('.isaret-balonu button[aria-pressed]').click()`); await bekle(500);
  await s.cek('isaretler-kutu.png');
  bak('balon tek satır', await s.js(`document.querySelector('.isaret-balonu').getBoundingClientRect().height < 42`));
  bak('ayar saklandı', await s.js(`JSON.parse(localStorage.getItem('pafta-isaret')).square`).then((a) => [a.color, a.strokeWidth, a.dolu]), ['#1f4fa3', 4, true]);
  await s.tikla(...n(540, 480)); await bekle(300);
  await sec('Kutu'); await ciz(470, 360, 540, 430); await tus('Escape', 27);

  // Kutuya sığmayan yazı: yazma bitince kutu uzar
  await tus('m', 77); await s.tikla(...n(200, 450)); await s.olana(`!!document.querySelector('[contenteditable=true]')`); await bekle(300);
  await yaz('uzun bir açıklama yazısı bu kutunun iki satırına sığmaz o yüzden aşağı doğru uzaması gerekir SONSOZCUK'); await bekle(500);
  await s.tikla(...n(540, 280)); await bekle(700);
  await tus('Escape', 27);

  // Panel
  await panel('İşaretler'); await bekle(600);
  let l = await satirlar();
  await s.cek('isaretler-panel.png');
  bak('panel sayısı', l.length, ham.length + 9);
  bak('üstü çizilinin altındaki metin', l.some((x) => /deneyinde numune/.test(x) || /gösterir\. Akma/.test(x)));
  bak('metin kutusu satırı', l.some((x) => x.includes('Türkçe: ğ ş ı İ')));
  await s.dugme('Çizim'); await bekle(200);
  bak('çizim süzgeci', (await satirlar()).length, ham.filter((a) => a.tur === 'Ink').length + 5);
  await s.dugme('Hepsi'); await bekle(200);
  await s.js(`[...document.querySelectorAll('.isaret-listesi li > button:first-child')].find(x=>x.innerText.includes('Daire')).click()`); await bekle(500);
  bak('satır seçer', await s.js(`!!document.querySelector('.isaret-balonu')`));
  await bas('[aria-label="Sil: Daire, sayfa 1"]');
  bak('satırdan silme', (await satirlar()).length, ham.length + 8);
  await tus('z', 90, 2); await bekle(500);
  bak('silme geri alınır', (await satirlar()).length, ham.length + 9);

  // Yer imi
  await panel('İçindekiler');
  await tus('b', 66); await bekle(600);
  bak('B yer imi', await s.js(`[...document.querySelectorAll('.panel .baslik')].map(x=>x.innerText)`), ['Sayfa 1']);
  await bas('[aria-label="Yeniden adlandır: Sayfa 1"]'); await yaz('Çekme deneyi: ğşıİ'); await tus('Enter', 13); await bekle(500);
  bak('yeniden adlandırma', await s.js(`[...document.querySelectorAll('.panel .baslik')].map(x=>x.innerText)`), ['Çekme deneyi: ğşıİ']);
  await panel('İşaretler'); await panel('İçindekiler');
  await s.dugme('Bu sayfaya yer imi ekle'); await bekle(600);
  await bas('[aria-label="Sil: Sayfa 1"]', 500);
  bak('silme', await s.js(`document.querySelectorAll('.panel .baslik').length`), 1);
  await s.cek('isaretler-yerimi.png');

  // Her yerde vurgula: tek geri alma
  await panel('İşaretler'); await bekle(600);
  const once = (await satirlar()).length;
  const beklenen = py(`d=f.open(sys.argv[1]);print(sum(p.get_text().lower().count('gerilme') for p in d))`, fileURLToPath(new URL('../test/pdf/tablet.pdf', import.meta.url)));
  const ara = async (soz) => { await tus('k', 75, 2); await yaz('her yerde'); await bekle(150); await tus('Enter', 13); await bekle(300); await yaz(soz); await bekle(150); await s.dugme('Hepsini vurgula'); await bekle(1200); };
  await ara('olmayansözcük');
  bak('bulunamayınca söyler', await s.js(`document.querySelector('.pencere .hata')?.innerText`), '"olmayansözcük" bu belgede bulunamadı.');
  await tus('Escape', 27);
  await ara('gerilme');
  bak('kaç yerde', await s.js(`document.querySelector('.bildirim').innerText`), `"gerilme" ${beklenen} yerde vurgulandı.`);
  bak('panele eklendi', (await satirlar()).length, once + beklenen);
  await s.cek('isaretler-hepsi.png');
  // Sayfa metni yalnız görünen satırlar için okunur.
  bak('satırda altındaki sözcük', (await satirlar()).filter((x) => /^gerilme \|/i.test(x)).length > 5);
  const v = py(`d=f.open(sys.argv[1]);n=0;px=None
for p in d:
  y=p.search_for('gerilme')
  for a in p.annots():
    if a.type[1]=='Highlight' and a.colors['stroke'][1]<0.9 and any(abs(a.rect.x0-r.x0)<1 and abs(a.rect.y0-r.y0)<1 for r in y):
      n+=1; px=px or list(p.get_pixmap(clip=a.rect).color_topusage()[1])
print(json.dumps([n,px]))`, await kaydet('isaretler-hepsi.pdf'));
  await bekle(600);
  bak('vurgular dosyada yerinde', v[0] === beklenen);
  bak('vurgu boyanmış', v[1][2] < 200 && v[1][0] > 220);
  // İçe aktarmanın geri alınışı motordan yanıt gelince görünür; süreye değil sonuca bakılır.
  const sayiOlana = async (k) => { await s.olana(`document.querySelectorAll('.isaret-listesi li').length===${k}`, 10000).catch(() => {}); await bekle(300); return (await satirlar()).length; };
  await tus('z', 90, 2); bak('tek geri alma', await sayiOlana(once), once);
  await tus('y', 89, 2); bak('yineleme', await sayiOlana(once + beklenen), once + beklenen);
  await tus('z', 90, 2); await sayiOlana(once);

  // Kaydet ve dosyayı dışarıda denetle
  const dosya = await kaydet('isaretler.pdf');
  const a = py(ISARETLER, dosya);
  const say = (t) => a.filter((x) => x.tur === t).length - ham.filter((x) => x.tur === t).length;
  bak('dosyada türler', ['StrikeOut', 'Squiggly', 'FreeText', 'Line', 'Square', 'Circle'].map(say), [1, 1, 2, 2, 2, 1]);
  bak('ok ucu', a.filter((x) => x.tur === 'Line' && x.uc).length, 1);
  const kutular = a.filter((x) => x.tur === 'Square');
  bak('kutu ayarı ve varsayılanı', kutular.map((x) => [x.en, x.dolgu, x.renk]), [[4, true, [0.12, 0.31, 0.64]], [4, true, [0.12, 0.31, 0.64]]]);
  bak('metin kutusu yazısı', a.find((x) => x.tur === 'FreeText').not.trim(), YAZI);
  const uzun = py(`d=f.open(sys.argv[1]);p=d[0];a=[a for a in p.annots() if a.type[1]=='FreeText'][1];p.get_pixmap(matrix=f.Matrix(3,3),clip=a.rect+(-4,-4,4,4)).save(sys.argv[2]);print(json.dumps([a.rect.height, a.rect.width]))`, dosya, fileURLToPath(new URL('isaretler-uzun.png', CIKTI)));
  bak('taşan kutu uzadı', uzun[0] > 45);
  const g = py(`d=f.open(sys.argv[1]);p=d[0];a=next(a for a in p.annots() if a.type[1]=='FreeText')
p.get_pixmap(matrix=f.Matrix(2,2)).save(sys.argv[2])
p.get_pixmap(matrix=f.Matrix(5,5),clip=a.rect+(-4,-4,4,4)).save(sys.argv[3])
o=d.xref_get_key(a.xref,'AP/N')[1].split()[0]
fonts=d.xref_get_key(int(o),'Resources/Font')[1]
da=d.xref_get_key(a.xref,'DA')[1]
print(json.dumps({'toc':[t[1] for t in d.get_toc()],'ap':fonts,'da':da,'satir':sorted(' '.join(w[4] for w in p.get_text('words',clip=a.rect+(-2,-2,2,2))).split())}))`, dosya, fileURLToPath(new URL('isaretler-sayfa.png', CIKTI)), fileURLToPath(new URL('isaretler-metin.png', CIKTI)));
  bak('yazı rengi tanımda da güncel', g.da.startsWith('0.122 0.31 0.639'));
  bak('yer imi dosyada', g.toc, ['Çekme deneyi: ğşıİ']);
  console.log('     metin kutusu görünüm yazı tipi:', g.ap);

  // Göm
  await tus('k', 75, 2); await yaz('sayfaya göm'); await bekle(150); await tus('Enter', 13); await bekle(300);
  await s.dugme('Göm'); await s.olana(`document.title.includes('gömülü')`); await s.olana(SAYFA_CIZILDI); await bekle(1200);
  await s.cek('isaretler-gomulu.png');
  const gomulu = await kaydet('isaretler-gomulu.pdf');
  bak('gömülüde işaret yok', py(ISARETLER, gomulu), []);
  const k = py(`d=f.open(sys.argv[1]);p=d[0];p.get_pixmap(matrix=f.Matrix(2,2)).save(sys.argv[2]);print(json.dumps([len(p.get_drawings()), p.get_text()]))`, gomulu, fileURLToPath(new URL('isaretler-gomulu-sayfa.png', CIKTI)));
  bak('çizimler sayfada', k[0] > 5);
  bak('metin kutusu sayfa metni oldu', k[1].replace(/\s+/g, ' ').includes('ğ ş ı İ Ğ Ş'));

  // 820 sayfa: panel ve her yerde vurgula arayüzü dondurmaz
  await s.git('http://localhost:1427/?dosya=buyuk-kitap.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(1000);
  const sure = await s.js(`(async()=>{const t=performance.now();document.querySelector('[aria-label="İşaretler"]').click();await new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));return performance.now()-t})()`);
  bak(`büyük belgede panel ${Math.round(sure)} ms`, sure < 500);
  await s.js(`window.__uzun=0;new PerformanceObserver(l=>l.getEntries().forEach(e=>__uzun=Math.max(__uzun,e.duration))).observe({type:'longtask'})`);
  await tus('k', 75, 2); await yaz('her yerde'); await bekle(150); await tus('Enter', 13); await bekle(300); await yaz('ARANAN'); await bekle(150);
  let t = Date.now(); await s.dugme('Hepsini vurgula'); await s.olana(`/yerde vurgulandı|bulunamadı/.test(document.querySelector('.bildirim').innerText+(document.querySelector('.hata')?.innerText??''))`, 40000);
  console.log('     ', await s.js(`document.querySelector('.bildirim').innerText`), `${Date.now() - t} ms, en uzun takılma ${Math.round(await s.js('__uzun'))} ms`);
  await bekle(1500); await s.cek('isaretler-buyuk.png');
  // Alt başlığı olan yer imi silinirken sorar
  py(`d=f.open();d.new_page();d.new_page();d.set_toc([[1,'Bölüm',1],[2,'Alt başlık',2]]);d.save(sys.argv[1]);print(1)`, fileURLToPath(new URL('agac.pdf', CIKTI)));
  await s.git('http://localhost:1427/?dosya=../out/agac.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await panel('İçindekiler'); await bas('[aria-label="Sil: Bölüm"]');
  bak('alt başlıklıyı silmek sorar', await s.js(`document.querySelector('[role=dialog] strong')?.innerText`), 'Başlık silinsin mi?');
  await s.cek('isaretler-sor.png'); await s.dugme('Hepsini sil'); await bekle(500);
  bak('hepsi silinir', await s.js(`document.querySelectorAll('.panel .baslik').length`), 0);
  await tus('z', 90, 2); await bekle(600);
  bak('silme geri alınır', await s.js(`document.querySelectorAll('.panel .baslik').length`) > 0);
  // Koyu tema ve bozuk ayar kaydı
  await s.js(`localStorage.setItem('pafta-isaret','{bozuk')`);
  await s.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
  await s.git('http://localhost:1427/?dosya=tarama.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(700); await olc();
  await sec('Kutu'); await ciz(80, 100, 250, 200); await tus('Escape', 27); await s.tikla(...n(80, 150)); await bekle(400);
  bak('bozuk kayıt yok sayılır', await s.js(`!!document.querySelector('.isaret-balonu')`));
  await panel('İşaretler'); await s.dugme('Şekil'); await bekle(300); await s.cek('isaretler-koyu.png');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('isaretler-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM');
await s.kapat(); process.exit(hata ? 1 : 0);
