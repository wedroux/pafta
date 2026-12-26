// PDF'in kendi yazısını değiştirme. Farklı programların çıktılarında denenir; sonuç PyMuPDF ile, yani Pafta'nınkinden başka bir motorla denetlenir.
// Bölümler ayrı ayrı da koşar: node tools/duzelt.mjs motor | arayuz | belge
import { execFileSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { edge, bekle, CIKTI, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const bolum = (ad) => !process.argv[2] || process.argv[2] === ad;
const cikti = (ad) => fileURLToPath(new URL(ad, CIKTI));
const py = (kod, ...a) => JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', 'import sys,json,pymupdf as f\n' + kod, ...a], { encoding: 'utf8', cwd: cikti('.') }));
/** Metin (boşluksuz), kutuların dışında değişen nokta sayısı, eski yazının dosyada kalıp kalmadığı, öteki sayfaların aynı kalması. */
const DENET = `import numpy as np
a,b,no,ciftler=f.open(sys.argv[1]),f.open(sys.argv[2]),int(sys.argv[3]),json.loads(sys.argv[4])
if len(sys.argv)>5: a.authenticate(sys.argv[5]); b.authenticate(sys.argv[5])
duz=lambda t:''.join(t.split()).replace('\\u00a0','').replace('ﬁ','fi').replace('ﬂ','fl').replace('ﬃ','ffi').replace('ﬀ','ff')
# Harfleri yerine göre dizer: üs ve eklenen yazı kendi satırında okunur
def satirlar(p):
    l=[(c['c'],c['origin'],x['dir'],y['size'],c['bbox']) for bl in p.get_text('rawdict')['blocks'] for x in bl.get('lines',[]) for y in x['spans'] for c in y['chars']]
    r={}
    for c,o,d,z,k0 in sorted(l,key=lambda t:-t[3]):
        n=(round(d[0]),round(d[1])); v=-o[0]*n[1]+o[1]*n[0]; u=o[0]*n[0]+o[1]*n[1]
        k=next((k for k in r if k[0]==n and abs(k[1]-v)<k[2]*.5),None) or (n,v,z); r.setdefault(k,[]).append((u,c,k0))
    return [(duz(''.join(c for _,c,_ in x)),[k for *_,k in x]) for x in (sorted(x,key=lambda t:t[0]) for x in r.values())]
P,Q=a[no],b[no]; S=satirlar(P),satirlar(Q); m=[t for t,_ in S[1]]
px=lambda p:np.frombuffer((x:=p.get_pixmap(dpi=144)).samples,dtype=np.uint8).reshape(x.h,x.w,x.n).astype(int)
fark=np.abs(px(P)-px(Q)).max(axis=2)>24
for e,y in ciftler:
    # Değişen satırın eski ve yeni harflerinin yeri sayılmaz
    for p,l in zip((P,Q),S):
        for t,ks in l:
            if not any(w and duz(w) in t for w in (e,y)): continue
            ks=[k for k in ks if k[2]>k[0]]
            r=f.Rect(ks[0])
            for k in ks: r|=f.Rect(k)
            r=r*p.rotation_matrix; r.normalize(); fark[max(0,int(r.y0*2)-4):int(r.y1*2)+4,max(0,int(r.x0*2)-4):int(r.x1*2)+4]=False
ham=b'\\n'.join((b.xref_stream(x) or b'') for x in range(1,b.xref_length()) if b.xref_is_stream(x) and '/XRef' not in b.xref_object(x)).lower()
iz=[e for e,y in ciftler if e and e not in y and len(e)>6 and e.isascii() and (e.lower().encode() in ham or e.encode().hex().encode() in ham)]
print(json.dumps({'iz':iz,'yeni':[y for _,y in ciftler if y and not any(duz(y) in t for t in m)],'eski':[e for e,y in ciftler if any(duz(e) in t for t in m) and duz(e) not in duz(y)],'disari':int(fark.sum()),'sayfa':len(a)==len(b),'oteki':all(a[i].get_text()==b[i].get_text() for i in range(len(a)) if i!=no),'uyari':f.TOOLS.mupdf_warnings()}))`;
const TEMIZ = { iz: [], yeni: [], eski: [], disari: 0, sayfa: true, oteki: true, uyari: '' };

const tikla = async (metin) => { const k = await s.olana(`(()=>{const e=[...document.querySelectorAll('.duzelt button')].find(b=>b.getAttribute('aria-label')===${JSON.stringify('Düzelt: ' + metin)});if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`, 6000); await s.tikla(...k); await s.olana(`document.activeElement?.getAttribute('aria-label')==='Yazının yeni hâli'`, 4000); };
const yazdir = async (t) => { await s.js('document.activeElement.select()'); t ? await s.cmd('Input.insertText', { text: t }) : await s.bas('Backspace', 8); await bekle(900); };
const serit = () => s.js(`document.querySelector('.duzelt-serit strong')?.innerText ?? null`);
const kutu = () => s.js(`document.querySelector('.duzelt-kutu p')?.innerText ?? null`);
const ac = async (d) => { await s.git('http://localhost:1427/?dosya=' + d); await s.olana(SAYFA_CIZILDI); await bekle(500); };
const basla = async () => { await s.arac('Yazıyı düzelt'); await s.olana(`/Değiştireceğin|yazı yok/.test(document.querySelector('.duzelt-serit strong')?.innerText??'')`); await bekle(150); };
const sekmeler = () => s.js(`[...document.querySelectorAll('.sekme')].map(x=>x.innerText.trim())`);
const uygula = async () => { const n = (await sekmeler()).length; await s.dugme('Uygula'); await s.olana(`document.querySelectorAll('.sekme').length>${n}||!/Yazılıyor/.test(document.querySelector('.duzelt-serit strong')?.innerText??'')`); await bekle(700); };
const kaydet = async (ad) => { await s.js(`window.__indi=null;HTMLAnchorElement.prototype.click=function(){fetch(this.href).then(r=>r.blob()).then(b=>{const o=new FileReader();o.onload=()=>__indi=o.result.split(',')[1];o.readAsDataURL(b)})}`); await s.bas('s', 83, 2); writeFileSync(cikti(ad), Buffer.from(await s.olana('__indi'), 'base64')); return cikti(ad); };

try {
  if (bolum('motor')) {
    // Tarayıcı çıktısı burada üretilir; Word'ünki varsa sınanır (test/pdf/y-word.pdf).
    await s.cmd('Page.navigate', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent('<style>body{font:14px Georgia}h1{font:700 26px Arial;text-align:center}p{text-align:justify;width:420px}</style><h1>Web çıktısı başlığı</h1><p>Tarayıcıdan alınan PDF dosyalarında yazı harf harf yerleştirilir, bu yüzden satır düzeni ayrı sınanır. Office efficient flow.</p>') }); await bekle(500);
    writeFileSync(cikti('web.pdf'), Buffer.from((await s.cmd('Page.printToPDF', {})).data, 'base64'));
    await s.git('http://localhost:1427/?dosya=yazilar.pdf'); await s.olana(SAYFA_CIZILDI);
    const Y = '/test/pdf/yazilar.pdf';
    const ISLER = [
      ['reportlab: her satır', Y, 0, [['Deney Raporu', 'Çekme Deneyi Raporu'], ['Date: 12.03.2024 Friday', 'Date: 24.12.2026 Thursday'], ['The yield point is 250 MPa here.', 'The yield point is about 275 MPa here.'], ['Akma gerilmesi 250 MPa olarak ölçüldü.', 'Akma gerilmesi 275 MPa olarak hesaplandı.'], ['Bu satır iki yana yaslıdır ve kalin biter.', 'Bu satır artık iki yana yaslıdır ve daha kalin biter.'], ['1.250,00', '11.250,75'], ['Kalem 1', 'Parça 1'], ['Dik yazı burada', 'Dik yazı değişti'], ['Renkli zeminde kırmızı yazı', 'Renkli zeminde yazı'], ['Ortak üst yazı', 'Yalnız bu sayfada']]],
      ['silme', Y, 0, [['Akma gerilmesi 250 MPa olarak ölçüldü.', ''], ['12,50', '']]],
      ['ortak form ikinci sayfada', Y, 1, [['Ortak üst yazı', 'Başka yazı']]],
      ['matplotlib Type3', Y, 2, [['Gerilme uzama grafiği', 'Gerilme ve uzama grafiği'], ['Maximum stress 420 MPa', 'Maximum stress 240 MPa']]],
      ['matplotlib TrueType', Y, 3, [['Maximum stress 420 MPa', 'Azami gerilme 420 MPa']]],
      ['çevrilmiş sayfa', Y, 4, [['Yatay sayfadaki yazı', 'Yatay sayfadaki uzun yazı']]],
      ['LaTeX gibi, üslü', Y, 6, [['The stress is given by E2', 'The new stress is given by E2 only'], ['first second third', 'first thirds'], ['relative (next) line', 'relative (next) lines']]],
      ['Edge çıktısı', '/test/out/web.pdf', 0, [['Web çıktısı başlığı', 'Yeni web başlığı'], ['yüzden satır düzeni ayrı sınanır. Office efficient flow.', 'yüzden satır düzeni ayrıca sınanır. Office efficient fflow!']]],
      ...(existsSync(new URL('../test/pdf/y-word.pdf', import.meta.url)) ? [['Word çıktısı', '/test/pdf/y-word.pdf', 0, [['Çekme Deneyi Raporu', 'Basma Deneyi Raporu (düzeltilmiş)'], ['Sonuç: numune 420 MPa gerilmede koptu, x2 terimi ihmal edildi.', 'Sonuç: numune 385 MPa gerilmede ezildi, x2 terimi hesaba katıldı.'], ['12,5 kN', '13,75 kN'], ['A1', 'B1'], ['Times yazısıyla bir satır daha.', 'Times yazısıyla WXYZ ğüşöçİ satır.']]]] : []),
    ];
    for (const [i, [ad, yol, no, d]] of ISLER.entries()) {
      const r = await s.js(`(async()=>{const u=await import('/src/moduller/duzelt/uygula.ts'); const {pdfLibYukle}=await import('/src/ortak/pdflib.ts');
        const v=new Uint8Array(await (await fetch('${yol}')).arrayBuffer()); const doc=await pdfLibYukle(v); const t=await doc.constructor.create(); const [p]=await t.copyPages(doc,[${no}]); t.addPage(p);
        const s=await u.sayfaAc(await t.save()); const l=s.model.satirlar.map(x=>x.metin); const d=${JSON.stringify(d)}; const yok=d.filter(x=>!l.includes(x[0])).map(x=>x[0]); if(yok.length) return {hata:'satır yok: '+yok+' / '+l};
        const e=d.map(([a,b])=>({satir:l.indexOf(a),metin:b}));
        try{ (await u.onizle(s,e,2)).forEach(o=>URL.revokeObjectURL(o.url)); const y=await u.hepsiniYaz(v,undefined,[{sira:${no},s,degisenler:e}]); let b='';for(let k=0;k<y.length;k+=32768)b+=String.fromCharCode(...y.subarray(k,k+32768)); return {veri:btoa(b)} }catch(h){ return {hata:String(h?.stack??h)} } })()`);
      if (r.hata) { bak(ad, r.hata, null); continue; }
      writeFileSync(cikti(`duzelt-${i}.pdf`), Buffer.from(r.veri, 'base64'));
      bak(ad, py(DENET, fileURLToPath(new URL('..' + yol, import.meta.url)), cikti(`duzelt-${i}.pdf`), String(no), JSON.stringify(d)), TEMIZ);
    }
  }

  if (bolum('arayuz')) {
    await ac('yazilar.pdf');
    await s.bas('y', 89); await s.olana(`document.querySelectorAll('.duzelt button').length>5`); bak('Y tuşu açar', await serit(), 'Değiştireceğin satıra tıkla');
    await s.bas('Escape', 27); await bekle(200); bak('Escape kapatır', await serit(), null);
    await basla();
    { const [a, c] = await s.js(`[1,3].map((i,k)=>{const r=document.querySelectorAll('.duzelt button')[i].getBoundingClientRect();return [r.x+r.width*(k?.7:.2),r.y+r.height/2]})`); await s.surukle(Array.from({ length: 12 }, (_, i) => [a[0] + ((c[0] - a[0]) * i) / 11, a[1] + ((c[1] - a[1]) * i) / 11])); await bekle(400); bak('satırın üstünde sürüklemek metin seçmez', await s.js(`document.querySelectorAll('.metin-balonu').length`), 0); }
    await tikla('Akma gerilmesi 250 MPa olarak ölçüldü.'); await yazdir('Akma gerilmesi 275 MPa olarak hesaplandı.'); await s.olana(`!!document.querySelector('.duzelt img')`, 4000);
    bak('yazarken önizleme var, uyarı yok', [await s.js(`document.querySelectorAll('.duzelt img').length`), await kutu(), await serit()], [1, null, '1 yazı değişti']); await s.cek('duzelt-arayuz.png');
    await s.bas('Enter', 13); await bekle(200); bak('Enter kutuyu kapatır, değişiklik kalır', [await s.js(`!!document.querySelector('.duzelt-kutu')`), await serit()], [false, '1 yazı değişti']);
    await tikla('Deney Raporu'); await yazdir('Çok uzun bir başlık '.repeat(5)); bak('sığmayınca uyarır', await kutu(), 'Yeni yazı yerine sığmıyor; yanındakinin üstüne ya da kenara taşıyor.');
    await s.bas('Escape', 27); await bekle(500); bak('Escape yalnız o satırı geri alır', [await serit(), await s.js(`document.querySelectorAll('.duzelt img').length`)], ['1 yazı değişti', 1]);
    await tikla('Kalem 2'); await yazdir('Kalem 9'); await yazdir('Kalem 2'); await s.bas('Enter', 13); await bekle(300); bak('eski hâline yazınca değişmemiş sayılır', await serit(), '1 yazı değişti');
    await tikla('7,25'); await yazdir('漢'); bak('yazılamayan harfi söyler, uygulamaz', [/eklenemiyor/.test(await kutu()), await s.js(`[...document.querySelectorAll('.duzelt-serit button')][0].disabled`)], [true, true]); await s.bas('Escape', 27); await bekle(500);
    await uygula(); bak('sonuç yeni sekmede, özgün duruyor', await sekmeler(), ['yazilar', 'yazilar-duzeltilmis']);
    bak('sekmede araç kapalı', await serit(), null);
    const D = [['Akma gerilmesi 250 MPa olarak ölçüldü.', 'Akma gerilmesi 275 MPa olarak hesaplandı.']];
    bak('kaydedilen dosya doğru', py(DENET, fileURLToPath(new URL('../test/pdf/yazilar.pdf', import.meta.url)), await kaydet('duzelt-arayuz.pdf'), '0', JSON.stringify(D)), TEMIZ);
    await basla(); await tikla(D[0][1]); await yazdir('Akma gerilmesi 300 MPa.'); await uygula(); bak('düzeltilmiş belge yeniden düzeltilir', py(DENET, cikti('duzelt-arayuz.pdf'), await kaydet('duzelt-arayuz2.pdf'), '0', JSON.stringify([[D[0][1], 'Akma gerilmesi 300 MPa.']])), TEMIZ);
  }

  if (bolum('belge')) {
    py(`d=f.open(); p=d.new_page(); p.insert_text((60,80),'Gizli rapor 2024'); p=d.new_page(); p.insert_text((60,80),'Ikinci sayfa')
r=d.get_new_xref(); d.update_object(r,'<</Type/XObject/Subtype/Image/Width 2/Height 1/BitsPerComponent 8/ColorSpace[/Indexed/DeviceRGB 1 <ff000000ff00>]>>'); d.update_stream(r,b'\\x00\\x01')
q=d[1]; g=d.get_new_xref(); d.update_object(g,'<<>>'); d.update_stream(g,b'q 100 0 0 50 60 200 cm /Palet Do Q'); q.set_contents(g); d.xref_set_key(q.xref,'Resources','<</XObject<</Palet %d 0 R>>>>'%r); d.xref_set_key(q.xref,'Annots','[<</Type/Annot/Subtype/Text/Rect[10 10 30 30]/Contents(AcikKalanNot)>>]'); d.xref_set_key(d.pdf_catalog(),'Lang','(tr-TR)')
d.save('duzelt-sifreli.pdf',encryption=f.PDF_ENCRYPT_AES_256,owner_pw='abc',user_pw='abc'); d.save('duzelt-kisitli.pdf',encryption=f.PDF_ENCRYPT_AES_256,owner_pw='sahip',user_pw='',permissions=f.PDF_PERM_PRINT); print(1)`);
    await s.git('http://localhost:1427/?dosya=../out/duzelt-sifreli.pdf'); await s.olana(`!!document.querySelector('input[type=password]')`); await s.js(`document.querySelector('input[type=password]').focus()`); await s.cmd('Input.insertText', { text: 'abc' }); await s.bas('Enter', 13); await s.olana(SAYFA_CIZILDI); await bekle(500);
    await basla(); await tikla('Gizli rapor 2024'); await yazdir('Gizli rapor 2026'); await s.bas('Enter', 13);
    await uygula(); const y = await kaydet('duzelt-sifreli2.pdf');
    bak('parolalı belge parolalı kalır', py(`d=f.open(sys.argv[1]); print(json.dumps([bool(d.needs_pass),d.authenticate('abc')>0]))`, y), [true, true]);
    bak('parolalı belgede yazı değişti', py(DENET, cikti('duzelt-sifreli.pdf'), y, '0', JSON.stringify([['Gizli rapor 2024', 'Gizli rapor 2026']]), 'abc'), TEMIZ);
    bak('parola her metni örter, palet bozulmaz', py(`h=open(sys.argv[1],'rb').read(); d=f.open(sys.argv[1]); d.authenticate('abc'); m=d[1].get_pixmap(); import pypdf; P=pypdf.PdfReader(sys.argv[1]); P.decrypt('abc'); print(json.dumps([b'AcikKalanNot' in h or b'AcikKalanNot'.hex().encode() in h.lower() or b'tr-TR' in h,m.pixel(75,620)[:3],m.pixel(150,620)[:3],[a['/Contents'] for a in P.pages[1]['/Annots']]]))`, y), [false, [255, 0, 0], [0, 255, 0], ['AcikKalanNot']]);
    await ac('../out/duzelt-kisitli.pdf'); await s.arac('Yazıyı düzelt'); await bekle(700); bak('kısıtlı belgede açılmaz', [await serit(), /kısıtlanmış/.test(await s.js(`document.querySelector('.bildirim')?.innerText ?? ''`))], [null, true]);
    await ac('tarama.pdf'); await basla(); bak('taranmış sayfada söyler', await serit(), 'Bu sayfada değiştirilebilecek yazı yok, taranmış olabilir');
    // İki sayfada birden, yakınlaştırılmış ve gece kâğıdında
    await ac('yazilar.pdf'); await basla(); await tikla('12,50'); await yazdir('99,99'); await s.bas('Enter', 13);
    await bekle(700); await s.js('document.activeElement.blur()'); await s.bas('g', 71); await bekle(500); await s.cek('duzelt-gece.png');
    bak('gece kâğıdında önizleme de koyu', await s.js(`(()=>{let n=0;for(let e=document.querySelector('.duzelt img');e;e=e.parentElement)n+=getComputedStyle(e).filter.includes('invert');return [n,!!document.querySelector('.sahne.gece')]})()`), [1, true]); await s.bas('g', 71);
    await s.js(`(()=>{const i=[...document.querySelectorAll('header.ust input')][0];i.focus();i.select()})()`); await s.cmd('Input.insertText', { text: '2' }); await s.bas('Enter', 13); await bekle(1200);
    await tikla('Üst yazısı ortak ikinci sayfa'); await yazdir('Üst yazısı ortak 2. sayfa'); await s.bas('Enter', 13); bak('iki sayfa birden sayılır', await serit(), '2 yazı değişti');
    await uygula(); const z = await kaydet('duzelt-iki.pdf'); bak('iki sayfa da yazıldı', py(`d=f.open(sys.argv[1]); print(json.dumps(['99,99' in d[0].get_text(),'12,50' in d[0].get_text(),'ortak 2. sayfa' in d[1].get_text().replace('\\n',''),len(d)]))`, z), [true, false, true, 7]);
  }
  bak('hata yok', s.hatalar, []);
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek(`duzelt-hata-${process.argv[2] ?? ''}.png`); }
console.log(hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
