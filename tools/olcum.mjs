// Ölçüm, belge bilgisi ve çeviri. Boylar çizim.pdf'te bilinir; dosyalar PyMuPDF ile denetlenir. Çeviride Claude taklit edilir.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { edge, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(type === 'keyDown' && !modifiers && (key === 'Enter' || key.length === 1) ? { text: key === 'Enter' ? '\r' : key } : {}) }); await bekle(250); };
const MM = 72 / 25.4; let r;
const olc = async () => { r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x,b.y,b.width/595]})()`); };
const n = (x, y) => [r[0] + x * r[2], r[1] + y * r[2]];
const arac = async (ad) => { await s.arac(ad); await bekle(400); };
const kapandi = () => s.olana(`!document.querySelector('.pencere')||document.querySelector('.pencere .hata')`).then(() => bekle(400)).then(() => s.js(`document.querySelector('.pencere .hata')?.innerText ?? null`));
const onayla = () => s.js(`document.querySelector('.pencere .dolu').click()`);
const alan = async (ad, v) => { await s.js(`(()=>{const e=[...document.querySelectorAll('.pencere .alan')].find(a=>a.querySelector('span').innerText===${JSON.stringify(ad)}).querySelector('input');e.focus();e.select()})()`); v ? await s.cmd('Input.insertText', { text: v }) : await tus('Backspace', 8); await bekle(80); };
const secenek = (ad) => s.js(`[...document.querySelectorAll('.pencere .secenek button')].find(b=>b.innerText===${JSON.stringify(ad)}).click()`);
const serit = () => s.js(`document.querySelector('.olcum-serit')?.innerText.split('\\n').join(' | ') ?? null`);
const bildirim = () => s.js(`document.querySelector('.bildirim').innerText`);
const liste = () => s.js(`[...document.querySelectorAll('.isaret-listesi li > button:first-child')].map(x=>x.innerText.split('\\n').join(' | '))`);
const py = (kod, ...a) => JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', 'import sys,json,pymupdf as f\n' + kod, ...a], { encoding: 'utf8' }));
const kaydet = async (ad) => { await s.js(`window.__indi=null;HTMLAnchorElement.prototype.click=function(){fetch(this.href).then(r=>r.blob()).then(b=>{const o=new FileReader();o.onload=()=>__indi=o.result.split(',')[1];o.readAsDataURL(b)})}`); await tus('s', 83, 2); const v = await s.olana('__indi'); const yol = fileURLToPath(new URL(ad, CIKTI)); writeFileSync(yol, Buffer.from(v, 'base64')); return yol; };
const ac = async (d) => { await s.git('http://localhost:1427/?dosya=' + d); await s.olana(SAYFA_CIZILDI); await bekle(700); await olc(); };
const mesafe = async (x1, y1, x2, y2) => { await s.surukle([n(x1, y1), n((x1 + x2) / 2, (y1 + y2) / 2), n(x2, y2)]); await bekle(500); };
const koseler = async (l) => { for (const [i, k] of l.entries()) { await s.tikla(...n(...k)); await bekle(i === l.length - 1 ? 60 : 450); } await s.cmd('Input.dispatchMouseEvent', { type: 'mousePressed', x: n(...l.at(-1))[0], y: n(...l.at(-1))[1], button: 'left', buttons: 1, clickCount: 2 }); await s.cmd('Input.dispatchMouseEvent', { type: 'mouseReleased', x: n(...l.at(-1))[0], y: n(...l.at(-1))[1], button: 'left', buttons: 0, clickCount: 2 }); await bekle(600); };
const sayi = (t) => +t.split(' ')[0].replace('.', '').replace(',', '.');
const yakin = (ad, t, beklenen, pay) => { const ok = Math.abs(sayi(t ?? 'x') - beklenen) <= pay; if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, `${t} (beklenen ${beklenen} ± ${pay})`); };
const KUTU = [[100, 300], [100 + 50 * MM, 300], [100 + 50 * MM, 300 + 40 * MM], [100, 300 + 40 * MM]];

// Bölümler ayrı ayrı da koşar: node tools/olcum.mjs bilgi
const bolum = (ad) => !process.argv[2] || process.argv[2] === ad;
try {
  if (bolum('olcum')) {
  await ac('cizim.pdf'); await s.js(`localStorage.clear()`); await ac('cizim.pdf');
  // Mesafe, ölçek ayarlanmamışken
  await tus('ö', 192); bak('Ö mesafeyi açar, şerit ölçeği söyler', await serit(), 'Mesafe: Boyunca sürükle, sonra ölçünün duracağı yere tıkla. | Ölçek 1:1 (ayarlanmadı) | Bitir');
  await mesafe(100, 200, 100 + 100 * MM, 200); await s.tikla(...n(240, 170)); await bekle(500); await s.js(`document.querySelector('[aria-label="İşaretler"]').click()`); await bekle(700); await olc();
  yakin('100 mm çizgi', (await liste())[0].split(' | ')[0], 100, 0.6);
  await s.cek('olcum-mesafe.png');
  await arac('Alan'); await koseler(KUTU); let l = await liste(); bak('alan eklendi', l.length, 2);
  yakin('50 x 40 mm alan', l.find((x) => /²/.test(x)), 2000, 30);
  await arac('Çevre'); await koseler(KUTU.slice(0, 3)); l = await liste(); bak('çevre eklendi', l.length, 3); yakin('iki kenar', l.at(-1), 90, 1);
  await s.cek('olcum-alan.png');

  // Ölçek: var olanlar yeniden hesaplanır
  await s.dugme('Bitir'); bak('Bitir şeridi kapatır', await serit(), null);
  await arac('Ölçek ayarla'); await s.cek('olcum-olcek.png'); await alan('Ölçek (kâğıt : gerçek)', 'saçma'); bak('anlaşılmaz ölçek ayarlanamaz', await s.js(`document.querySelector('.pencere .dolu').disabled`));
  await alan('Ölçek (kâğıt : gerçek)', '1:50'); await secenek('m'); await secenek('2'); await onayla(); bak('ölçek ayarlandı', await kapandi(), null); bak('bildirim', await bildirim(), 'Ölçek 1:50, birim m');
  await bekle(500); l = await liste(); yakin('1:50 mesafe', l.find((x) => !/²/.test(x)), 5, 0.04); yakin('1:50 alan', l.find((x) => /²/.test(x)), 5, 0.1); bak('birim m', / m \|/.test(l.find((x) => !/²/.test(x)).replace(/ m$/, ' m |')));
  // Excel
  await arac('Ölçüleri Excel’e aktar'); await s.olana(`globalThis.__cikti?.length`);
  const xl = await s.js(`btoa(String.fromCharCode(...__cikti[0].veri))`); const xlYol = fileURLToPath(new URL('olculer.xlsx', CIKTI)); writeFileSync(xlYol, Buffer.from(xl, 'base64'));
  const tablo = JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', 'import openpyxl,json,sys;print(json.dumps([list(r) for r in openpyxl.load_workbook(sys.argv[1]).active.iter_rows(values_only=True)]))', xlYol], { encoding: 'utf8' }));
  bak('Excel başlığı', tablo[0], ['Sayfa', 'Tür', 'Değer', 'Birim', 'Ölçek']); bak('Excel satırları', tablo.slice(1).map((x) => [x[0], x[1], typeof x[2], x[3], x[4]]), [[1, 'Mesafe', 'number', 'm', '1:50'], [1, 'Alan', 'number', 'm²', '1:50'], [1, 'Çevre', 'number', 'm', '1:50']]);
  // Bilinen boydan
  await arac('Ölçek ayarla'); await s.dugme('Boyunu bildiğin bir çizgiden bul'); await bekle(400); bak('kalibre şeridi', await serit(), 'Boyunu bildiğin çizginin üstünden sürükle. | Bitir');
  await mesafe(100, 200, 100 + 100 * MM, 200); bak('boy sorulur', await s.js(`document.querySelector('.pencere strong').innerText`), 'Bu çizgi gerçekte ne kadar?');
  await alan('Gerçek boyu', '1.000'); await alan('Gerçek boyu', '1000'); await secenek('mm'); await secenek('0'); await s.cek('olcum-kalibre.png'); await onayla(); bak('kalibre oldu', await kapandi(), null);
  yakin('bulunan ölçek', (await bildirim()).replace(/.*1:(\S+).*/, '$1 x'), 10, 0.1); await bekle(500); yakin('kalibre sonrası mesafe', (await liste())[0], 1000, 6);
  bak('kalibre çizgisi belgede kalmaz', (await liste()).length, 3);
  await s.js(`document.activeElement.blur()`); await tus('z', 90, 2); await bekle(500); yakin('tek geri alma eski ölçek', (await liste())[0], 5, 0.04); await tus('y', 89, 2); await bekle(400);
  const yol = await kaydet('olcum.pdf');
  const diskte = py(`d=f.open(sys.argv[1]);print(json.dumps([[a.type[1],a.info['content'],'/Measure' in d.xref_object(a.xref)] for p in d for a in p.annots()]))`, yol);
  bak('dosyada üç ölçü, ölçeğiyle', diskte.map((x) => [x[0], x[2]]), [['Line', true], ['Polygon', true], ['PolyLine', true]]); yakin('dosyadaki yazı', diskte[0][1], 1000, 6);
  py(`d=f.open(sys.argv[1]);d[0].get_pixmap(dpi=90).save(sys.argv[2]);print(1)`, yol, fileURLToPath(new URL('olcum-mupdf.png', CIKTI)));

  }
  if (bolum('bilgi')) {
  await ac('cizim.pdf'); await arac('Belge bilgisi'); await s.olana(`document.querySelectorAll('.pencere .alan input').length===4`);
  bak('var olan bilgi', await s.js(`[...document.querySelectorAll('.pencere .alan input')].map(x=>x.value)`), ['Eski başlık', 'Eski Yazar', '', '']); await s.cek('bilgi.png');
  await alan('Başlık', 'Mil yatağı ğüşıöç İ'); await alan('Yazar', ''); await alan('Konu', 'Makine'); await alan('Anahtar sözcükler', 'mil, yatak'); await onayla(); bak('bilgi değişti', await kapandi(), null); await s.olana(SAYFA_CIZILDI); await bekle(500);
  const BILGI = `def nesne(d,x):
  try: return d.xref_object(x)
  except RuntimeError: return ''
d=f.open(sys.argv[1]);h=open(sys.argv[1],'rb').read();m=d.metadata;print(json.dumps([m['title'],m['author'],m['subject'],m['keywords'],m['creator'],m['creationDate'],d.get_xml_metadata(),b'XMP Yazar' in h,any('Eski' in nesne(d,x) for x in range(1,d.xref_length())),len(d)]))`;
  bak('dosyadaki bilgi, XMP ve eski ad yok', py(BILGI, await kaydet('bilgi.pdf')), ['Mil yatağı ğüşıöç İ', '', 'Makine', 'mil, yatak', 'Örnek Program', "D:20240312101500+03'00'", '', false, false, 2]);
  await ac('cizim.pdf'); await arac('Belge bilgisi'); await s.olana(`document.querySelectorAll('.pencere .alan input').length===4`); await s.dugme('Bütün alanları boşalt'); await s.js(`document.querySelector('.bilgi-iz input').click()`); await onayla(); bak('hepsi silindi', await kapandi(), null); await s.olana(SAYFA_CIZILDI); await bekle(500);
  bak('dosyada hiç iz yok', py(BILGI, await kaydet('bilgi-bos.pdf')).slice(0, 9).map((x) => x || ''), ['', '', '', '', '', '', '', '', '']);

  // Parolalı belge parolasını ve yeni bilgiyi korur
  await ac('cizim.pdf'); await arac('Parola koy');
  for (const i of [1, 2]) { await s.js(`document.querySelector('.pencere label:nth-of-type(${i}) input').focus()`); await s.cmd('Input.insertText', { text: 'deneme-ş1' }); }
  await s.dugme('Parolalı kopya oluştur'); await s.olana(`document.querySelectorAll('.sekme').length===2`); await s.olana(SAYFA_CIZILDI); await bekle(700);
  await arac('Belge bilgisi'); await s.olana(`document.querySelectorAll('.pencere .alan input').length===4`); await alan('Yazar', 'Yeni Yazar'); await onayla(); bak('parolalı belgede değişti', await kapandi(), null); await s.olana(`document.querySelectorAll('.sekme').length===3`); await s.olana(SAYFA_CIZILDI); await bekle(500);
  bak('parola durur, bilgi yeni', py(`d=f.open(sys.argv[1]);k=bool(d.needs_pass);a=d.authenticate('deneme-ş1');print(json.dumps([k,a>0,d.metadata['title'],d.metadata['author'],d[0].get_text()[:10].replace('\\xa0',' ')]))`, await kaydet('bilgi-parolali.pdf')), [true, true, 'Eski başlık', 'Yeni Yazar', 'Mil yatağı']);
  await arac('Parolayı kaldır'); await s.olana(`document.querySelector('.pencere')?.innerText.includes('Parolasız bir kopya')`); await onayla(); bak('parola kalktı', await kapandi(), null); await s.olana(`document.querySelectorAll('.sekme').length===4`); await s.olana(SAYFA_CIZILDI); await bekle(500);
  bak('parola kalkınca bilgi kaybolmaz, eskisi dosyada kalmaz', py(BILGI, await kaydet('bilgi-parolasiz.pdf')).filter((_, i) => [0, 1, 7].includes(i)), ['Eski başlık', 'Yeni Yazar', false]);
  }
  if (bolum('ceviri')) {
  await ac('cizim.pdf'); const taklit = `globalThis.__sorulan=[];globalThis.__cevir=(o)=>{__sorulan.push(o);return new Promise((r)=>setTimeout(()=>r('ÇEVİRİ '+__sorulan.length+': '+o.dil),400))}`; await s.js(taklit);
  const cev = (q = '.ceviri-sonuc') => s.js(`document.querySelector('${q}')?.innerText ?? null`);
  await s.surukle([n(62, 511), n(200, 511), n(330, 511)]); await bekle(400); await s.js(`[...document.querySelectorAll('.metin-balonu button')].at(-1).click()`); await s.olana(`!!document.querySelector('.ceviri-sonuc')`);
  bak('seçim çevrildi', [await cev(), await s.js(`[__sorulan[0].metin,__sorulan[0].model,__sorulan[0].dil]`)], ['ÇEVİRİ 1: Türkçe', ['Tensile stress is the applied force divided by the cro', 'claude-sonnet-5-6', 'Türkçe']]);
  await s.cek('ceviri.png'); await s.dugme('Not olarak ekle'); await bekle(600); bak('not eklendi', await bildirim(), 'Çeviri, sayfaya not olarak eklendi.');
  await s.dugme('Bu sayfayı çevir'); await s.olana(`document.querySelector('.ceviri-sonuc')?.innerText.startsWith('ÇEVİRİ 2')`); bak('sayfanın tamamı, yalnız o sayfa', await s.js(`[__sorulan[1].metin.includes('Mil yatağı, pafta 1'),__sorulan[1].metin.includes('elastic behaviour'),__sorulan[1].metin.includes('pafta 2')]`), [true, true, false]);
  await s.dugme('Bu sayfayı çevir'); await bekle(1500); bak('aynı metin yeniden sorulmaz', await s.js(`__sorulan.length`), 2);
  await s.js(`(()=>{const e=document.querySelector('.ceviri select');e.value='Almanca';e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await s.dugme('Almancaya çevir'); await s.olana(`document.querySelector('.ceviri-sonuc')?.innerText==='ÇEVİRİ 3: Almanca'`); bak('başka dile', true);
  await s.js(`globalThis.__cevir=()=>Promise.reject('Claude çeviremedi. Limit doldu')`); await s.js(`(()=>{const e=document.querySelector('.ceviri select');e.value='Fransızca';e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await s.dugme('Fransızcaya çevir'); await bekle(300); bak('hata panelde', await cev('.ceviri .hata'), 'Claude çeviremedi. Limit doldu');
  await s.js(`globalThis.__cevir=()=>new Promise(()=>{})`); await s.dugme('Bu sayfayı çevir'); await s.olana(`[...document.querySelectorAll('.ceviri button')].some(b=>b.innerText==='Durdur')`); await s.dugme('Durdur'); await bekle(200); bak('durdurulur', await s.js(`document.querySelector('.ceviri-is').innerText`), 'Bu sayfayı çevir');
  const notYol = await kaydet('ceviri-not.pdf'); bak('not dosyada', py(`d=f.open(sys.argv[1]);print(json.dumps([[a.type[1],a.info['content']] for p in d for a in p.annots()]))`, notYol), [['Text', 'ÇEVİRİ 1: Türkçe']]);
  // Taranmış sayfa ve kişisel görünen dosya
  await ac('tarama.pdf'); await s.js(taklit); await arac('Bu sayfayı çevir'); await s.olana(`!!document.querySelector('.ceviri .hata')`); bak('taranmış sayfa söylenir, sorulmaz', [await cev('.ceviri .hata'), await s.js('__sorulan.length')], ['Bu sayfalar taranmış, içinde metin yok.', 0]);
  await ac('cizim.pdf?transkript.pdf'); await s.js(taklit); await arac('Bu sayfayı çevir'); await s.olana(`!!document.querySelector('.ceviri-uyari')`); bak('kişisel görünen dosyada önce sorar', await s.js('__sorulan.length'), 0); await s.cek('ceviri-uyari.png');
  await s.dugme('Yine de çevir'); await s.olana(`!!document.querySelector('.ceviri-sonuc')`); bak('onayla çevirir', await s.js('__sorulan.length'), 1);
  }
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek(`olcum-hata-${process.argv[2] ?? ''}.png`).catch(() => {}); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
