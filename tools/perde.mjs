// Çözüm perdesi: satırların doğru yerden ayrılması, tuşlar, fare, iki sütun, eğik tarama, çevrilmiş sayfa, takılınan yerler.
// Bölümler ayrı ayrı da koşar: node tools/perde.mjs satir | arayuz | takilan
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const bolum = (ad) => !process.argv[2] || process.argv[2] === ad;
const ac = async (d) => { await s.git('http://localhost:1427/?dosya=' + d); await s.olana(SAYFA_CIZILDI); await bekle(500); };
const sayfayaGit = async (n) => { await s.js(`document.querySelector('header.ust .sayfa input').focus()`); await s.cmd('Input.insertText', { text: String(n) }); await s.bas('Enter', 13); await s.olana(`+document.querySelector('header.ust .sayfa input').value===${n}`); await bekle(700); };
const tus = async (key, vk, n = 1, mod = 0) => { for (let i = 0; i < n; i++) await s.bas(key, vk, mod); await bekle(250); };
const bosluk = (n) => tus(' ', 32, n), yukari = (n) => tus('ArrowUp', 38, n);
const perde = (n) => `document.querySelector('.cozum[data-sayfa="${n}"]')`;
/** Kenarın sayfadaki yeri (yüzde); perde bütünüyle açıksa null. */
const kenar = (n) => s.js(`(()=>{const k=${perde(n)}?.querySelector('.cozum-kenar');return k?+parseFloat(k.style.top).toFixed(1):null})()`);
const ortu = (n) => s.js(`${perde(n)}?.querySelectorAll('.cozum-ortu').length ?? -1`);
const serit = () => s.js(`document.querySelector('.cozum-serit strong')?.innerText ?? null`);
const sayfa = () => s.js(`+document.querySelector('header.ust .sayfa input').value`);
const bildirim = () => s.js(`document.querySelector('.bildirim')?.innerText ?? ''`);
/** Sayfada (x, y oranı, y sayfa boyuna göre) bir yere tıklar. */
const yer = (n, x, y) => s.js(`(()=>{const r=${perde(n)}.getBoundingClientRect();return [r.x+r.width*${x},r.y+r.height*${y}]})()`);
/** O noktada üstte duran örtü mü. */
const ortulu = async (n, x, y) => s.js(`(()=>{const [x,y]=${JSON.stringify(await yer(n, x, y))};return !!document.elementFromPoint(x,y)?.closest('.cozum-ortu')})()`);
const kenarEkranda = () => s.js(`(()=>{const k=document.querySelector('.cozum-kenar[data-son]')?.getBoundingClientRect(),a=document.querySelector('.sahne').getBoundingClientRect();return !!k&&k.top>=a.top&&k.top<=a.bottom})()`);

try {
  if (bolum('satir')) {
    await s.git('http://localhost:1427/'); await s.olana(`document.readyState==='complete'`);
    // Sayfalar PyMuPDF ile, yani başka bir motorla çizilir; satır sınırının hiçbir sözcüğü kesmediği de onun yerlerinden denetlenir.
    const py = JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', `import pymupdf,json,base64,sys
d=pymupdf.open(sys.argv[1]); l=[]
for p in d:
    w=[(k[0]/p.rect.width,(k[1]+(k[3]-k[1])*.3)/p.rect.width,k[2]/p.rect.width,(k[3]-(k[3]-k[1])*.27)/p.rect.width) for k in (pymupdf.Rect(x[:4])*p.rotation_matrix for x in p.get_text('words'))]
    l.append([base64.b64encode(p.get_pixmap(matrix=pymupdf.Matrix(*[1000/p.rect.width]*2)).tobytes('png')).decode(),w])
print(json.dumps(l))`, fileURLToPath(new URL('../test/pdf/cozumlu.pdf', import.meta.url))], { encoding: 'utf8', maxBuffer: 1e8 }));
    await s.js(`window.__p=${JSON.stringify(py)};0`);
    const r = await s.js(`(async()=>{const m=await import('/src/moduller/perde/satirlar.ts');const l=[];for(const [png,w] of __p){const b=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());const x=new OffscreenCanvas(b.width,b.height).getContext('2d');x.drawImage(b,0,0);
      const t=performance.now(),d=m.satirBul(x.getImageData(0,0,b.width,b.height)),ms=performance.now()-t; let k=m.KAPALI,n=0; while(!m.acikMi(d,k)&&n<999)k=m.ileri(d,k),n++; let g=k,e=0; while(!(g.b===0&&g.y<0)&&e<999)g=m.geri(d,g),e++;
      const kesilen=w.filter(([x0,y0,x1,y1])=>d.bolgeler.some(q=>(x0+x1)/2>q.x0&&(x0+x1)/2<q.x1&&q.sinirlar.some(z=>z.y>y0&&z.y<y1))).length;
      l.push({satir:d.bolgeler.map(q=>q.sinirlar.length),egim:Math.round(d.egim*1800/Math.PI)/10,ileri:n,geri:e,paragraf:d.bolgeler.flatMap(q=>q.sinirlar).filter(z=>z.paragraf).length,kesilen,ms})} return l})()`);
    const al = (i, ...k) => k.map((x) => r[i][x]);
    bak('metin: 14 satır, 4 paragraf, geri dönüş aynı adımda', al(0, 'satir', 'paragraf', 'ileri', 'geri'), [[14], 4, 14, 14]);
    bak('kesirler bölünmez, çerçeve satırları birleştirmez', al(1, 'satir'), [[6]]);
    bak('başlık, sol sütun, sağ sütun, sayfa numarası', al(2, 'satir'), [[1, 40, 41, 1]].flat(0));
    bak('eğik, gölgeli, tozlu tarama', [r[3].satir, Math.abs(r[3].egim - 1.7) < 0.2], [[14], true]);
    bak('çevrilmiş sayfa', al(4, 'satir'), [[3]]);
    bak('boş sayfa tek basışta açılır', al(5, 'satir', 'ileri'), [[1], 1]);
    bak('büyük şekil parça parça açılır', r[6].satir[0] >= 4);
    bak('kalemle yazılmış satırlar', al(7, 'satir'), [[3]]);
    bak('hiçbir sınır yazıyı kesmez', r.map((x) => x.kesilen), r.map(() => 0));
    console.log('      sayfa başına ms:', r.map((x) => Math.round(x.ms)).join(' '));
  }

  if (bolum('arayuz')) {
    // Bütün sayfa ekranda olsun ki her noktası sorulabilsin; kaydırma tarama.pdf ile sınanır.
    await ac('cozumlu.pdf'); await sayfayaGit(1); await s.arac('Sayfayı sığdır'); await bekle(500);
    await s.arac('Çözüm perdesi'); await s.olana(`!!document.querySelector('.cozum-serit')`); await bekle(600);
    bak('menüden açılır, sayfa örtülü', [await ortu(1), await ortulu(1, 0.3, 0.1), await kenar(1)], [1, true, 0]); await s.cek('perde-kapali.png');
    await bosluk(1); const bir = await kenar(1);
    bak('Boşluk ilk satırı açar, gerisi örtülü', [await ortulu(1, 0.12, 0.09), await ortulu(1, 0.3, 0.13)], [false, true]);
    bak('Boşluk menüyü yeniden açmaz', await s.js(`!!document.querySelector('.arac-menusu')`), false);
    await bosluk(3); const dort = await kenar(1); await s.cek('perde-soru.png');
    await yukari(3); bak('yukarı ok aynı yere döner', await kenar(1), bir);
    await tus('Enter', 13); bak('Enter paragrafı açar', await kenar(1), dort);
    await tus('ArrowDown', 40); const bes = await kenar(1); await tus(' ', 32, 1, 8); bak('aşağı ok satır açar, Shift Boşluk kapatır', [bes > dort, await kenar(1)], [true, dort]);
    await s.tikla(...(await yer(1, 0.4, 0.335))); await bekle(250); const tik = await kenar(1); bak('örtüye tıklayınca o satıra kadar açılır', tik > 33.5 && tik < 35.5);
    const [kx, ky] = await s.js(`(()=>{const r=document.querySelector('.cozum-kenar').getBoundingClientRect();return [r.x+r.width/2,r.y+6]})()`); const [, hy] = await yer(1, 0.5, 0.2);
    await s.surukle([[kx, ky], [kx, (ky + hy) / 2], [kx, hy]]); await bekle(400); bak('kenar sürüklenir', Math.abs((await kenar(1)) - 20) < 1);
    bak('sürüklemek metin seçmez, belgeyi değiştirmez', await s.js(`[getSelection().toString(), document.querySelectorAll('.metin-balonu').length, document.querySelectorAll('.sekme i').length]`), ['', 0, 0]);
    // Motorun kendi seçimi tarayıcınınkinden ayrıdır; seçim balonundan anlaşılır.
    const secili = () => s.js(`!!document.querySelector('.metin-balonu')`), cek = async (n, a, b, adim = 12) => { const [x1, y1] = await yer(n, ...a), [x2, y2] = await yer(n, ...b); await s.surukle(Array.from({ length: adim + 1 }, (_, i) => [x1 + ((x2 - x1) * i) / adim, y1 + ((y2 - y1) * i) / adim])); await bekle(400); };
    await cek(1, [0.15, 0.3], [0.6, 0.5]); bak('örtünün üstünde sürüklemek alttaki metni seçmez', await secili(), false);
    await yukari(30); await bosluk(5); await cek(1, [0.13, 0.095], [0.5, 0.13]); bak('açık yerde metin yine seçilir', await secili());
    { const [x, y] = await s.js(`(()=>{const r=document.querySelector('.cozum-kenar').getBoundingClientRect();return [r.x+r.width/2,r.y+6]})()`); await s.surukle([[x, y], [x, y + 30], [x, y + 60]]); await bekle(400); } bak('perde çekilince eski seçim kalkar', await secili(), false);
    for (let i = 0; i < 14 && (await kenar(1)) !== null; i++) await tus('ArrowDown', 40); bak('sayfa bitince kalkar', await kenar(1), null);
    await bosluk(1); bak('sonraki sayfaya geçer, ilk satırını açar', [await sayfa(), (await kenar(2)) > 0, await kenarEkranda()], [2, true, true]);
    await sayfayaGit(3); await bosluk(1); bak('iki sütun: başlık açık, iki sütun kapalı', [await ortu(3), await ortulu(3, 0.2, 0.3), await ortulu(3, 0.7, 0.3)], [3, true, true]);
    await bosluk(20); bak('sol sütun açılırken sağ kapalı kalır', [await ortulu(3, 0.2, 0.2), await ortulu(3, 0.7, 0.2), await ortulu(3, 0.2, 0.6), await kenarEkranda()], [false, true, true, true]); await s.cek('perde-sutun.png');
    await bosluk(21); bak('sol bitince sağ sütun başlar', [await ortulu(3, 0.2, 0.6), await ortulu(3, 0.7, 0.6), await ortulu(3, 0.7, 0.115)], [false, true, false]);
    await sayfayaGit(4); await bosluk(3); await s.cek('perde-egik.png');
    bak('eğik taramada kenar da eğik', await s.js(`Math.abs(parseFloat(${perde(4)}.querySelector('.cozum-kenar').style.rotate)*180/Math.PI-1.7)<.2`));
    bak('eğik sayfada köşeler örtülü', [await ortulu(4, 0.005, 0.92), await ortulu(4, 0.995, 0.92), await ortulu(4, 0.995, 0.4)], [true, true, true]);
    await sayfayaGit(5); await bosluk(1); bak('çevrilmiş sayfada yukarıdan aşağıya', [await ortulu(5, 0.4, 0.1), await ortulu(5, 0.4, 0.5), await s.js(`Math.round(${perde(5)}.querySelector('.cozum-kenar').getBoundingClientRect().height)`)], [false, true, 2]); await s.cek('perde-cevrik.png');
    await tus('p', 80); bak('P kapatır', [await serit(), await s.js(`document.querySelectorAll('.cozum').length`)], [null, 0]);
    await tus('p', 80); await bekle(500); bak('yeniden açınca baştan kapalı, önceki sayfalar açık', [await kenar(5), await ortu(4)], [0, 0]);
    await s.arac('Görünümü döndür'); await bekle(900); await sayfayaGit(1); await tus('Escape', 27); await tus('p', 80); await bekle(700); await bosluk(1);
    bak('döndürülmüş görünümde de ekranda yukarıdan iner', [await ortulu(1, 0.5, 0.95), await s.js(`Math.round(${perde(1)}.querySelector('.cozum-kenar').getBoundingClientRect().height)`)], [true, 2]);
    await tus('Escape', 27); bak('Escape kapatır', await serit(), null);
    await tus('ArrowRight', 39); await tus(' ', 32); bak('perde kapalıyken Boşluk perde açmaz', await s.js(`document.querySelectorAll('.cozum').length`), 0);
    // İki sayfa yan yana: kenarı görünen sayfa sürer
    await ac('cozumlu.pdf'); await s.arac('İki sayfa yan yana'); await bekle(700); await sayfayaGit(1); await tus('p', 80); await bekle(700);
    await s.tikla(...(await yer(2, 0.4, 0.09))); await bekle(300); const sag = await kenar(2); await bosluk(1);
    bak('yan yana sayfada dokunulan sayfa sürer', [(await kenar(2)) > sag, await kenar(1)], [true, 0]);
    await s.js(`document.querySelector('header.ust [aria-label="Genişliğe sığdır"]').focus()`); await tus('Escape', 27);
    // Ekrandan taşan sayfada kenar görünür kalır
    await ac('tarama.pdf'); await tus('p', 80); await bekle(700);
    { const ust = () => s.js(`Math.round(${perde(1)}.getBoundingClientRect().top)`), [x, y] = await s.js(`(()=>{const r=document.querySelector('.sahne').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height*.7]})()`), once = await ust();
      const parmak = (type, k) => s.cmd('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: y - k }] });
      await parmak('touchStart', 0); for (let i = 1; i <= 10; i++) { await parmak('touchMove', i * 15); await bekle(16); } await parmak('touchEnd', 0);
      await bekle(700); bak('örtünün üstünde parmakla kaydırılır', once - (await ust()) > 80); }
    let hep = true; for (let i = 0; i < 24; i++) { await bosluk(1); hep &&= await kenarEkranda(); } bak('uzun sayfada kenar hep ekranda', hep);
    await tus('g', 71); await s.cek('perde-gece.png'); bak('gece kâğıdında örtü koyu', await s.js(`getComputedStyle(document.querySelector('.cozum-ortu')).backgroundColor`), 'rgb(31, 43, 40)'); await tus('g', 71);
    await tus('v', 86); bak('öteki kısayollar çalışır', await serit(), 'Boşluk: satır · Enter: paragraf · ↑: geri');
  }

  if (bolum('takilan')) {
    await ac('cozumlu.pdf'); await s.js(`localStorage.removeItem('pafta-takildim')`);
    await s.arac('Takıldığım yerler'); await bekle(300); bak('işaret yokken nedenini söyler', await bildirim(), 'Bu belgede takıldığın yer yok. Çözüm perdesi açıkken T ile işaretlersin.');
    await tus('p', 80); await bekle(600); await bosluk(5); const y1 = await kenar(1);
    await tus('t', 84); bak('T işaretler', [await s.js(`document.querySelectorAll('.cozum-takilan').length`), await s.js(`[...document.querySelectorAll('.cozum-serit button')].map(b=>b.innerText)`)], [1, ['Takıldım', 'Takıldıklarım (1)', 'Bitir']]);
    await tus('t', 84); bak('aynı yerde T işareti kaldırır', await s.js(`document.querySelectorAll('.cozum-takilan').length`), 0);
    await s.dugme('Takıldım'); await bekle(200); await bosluk(1); bak('düğmeden sonra Boşluk perdeyi açar', (await kenar(1)) > y1);
    await sayfayaGit(4); await bosluk(5); const y4 = await kenar(4); await tus('t', 84); await s.cek('perde-takildi.png');
    // Yeniden açılınca durur
    await ac('cozumlu.pdf'); await s.arac('Takıldığım yerler'); await bekle(900);
    bak('ilk yere gider, perde orada', [await serit(), await sayfa(), await kenar(1)], ['Takıldığın 1/2', 1, y1]);
    bak('çevresi örtülü', await ortulu(1, 0.3, 0.35)); await bosluk(2);
    await s.dugme('Sıradaki'); await bekle(1200); bak('sıradakine gider', [await serit(), await sayfa(), await kenar(4), await kenarEkranda()], ['Takıldığın 2/2', 4, y4, true]); await s.cek('perde-tekrar.png');
    await s.dugme('Sıradaki'); await bekle(900); bak('sondan başa döner, perde yine işaretli yerde', [await serit(), await kenar(1)], ['Takıldığın 1/2', y1]);
    await s.dugme('Çözdüm'); await bekle(300); bak('Çözdüm işareti kaldırır', await s.js(`Object.values(JSON.parse(localStorage.getItem('pafta-takildim'))).map(l=>l.map(x=>x.sayfa))`), [[4]]);
    await s.arac('Sayfayı sığdır'); await bekle(500); await s.tikla(...(await yer(1, 0.5, 0.92))); await bekle(300); await tus('t', 84); bak('bütünüyle açık sayfada T uyarır', [await kenar(1), /^Bu sayfa bütünüyle açık/.test(await bildirim())], [null, true]);
    bak('belge değişmedi', await s.js(`document.querySelectorAll('.sekme i').length`), 0);
    await s.js(`localStorage.removeItem('pafta-takildim')`);
  }
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('perde-hata.png'); }
bak('konsol temiz', s.hatalar, []);
console.log(hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
