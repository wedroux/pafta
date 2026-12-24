// Üst bar: her araca bir menüden ulaşılır; fare, klavye, dışarı tıklama; dar pencerede taşma yok.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge({ en: 1280, boy: 860 }); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const tus = async (key, vk, modifiers = 0) => {
  const text = key === 'Enter' ? '\r' : key.length === 1 && !modifiers ? key : undefined;
  for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(text && type === 'keyDown' ? { text } : {}) });
  await bekle(150);
};
const ok = { sol: () => tus('ArrowLeft', 37), yukari: () => tus('ArrowUp', 38), sag: () => tus('ArrowRight', 39), asagi: () => tus('ArrowDown', 40) };
const dugme = (m) => `document.querySelector('header.ust [data-menu="${m}"]')`;
const kutu = (q) => s.js(`(()=>{const r=${q}.getBoundingClientRect();return {x:r.x,y:r.y,en:r.width,boy:r.height,sag:r.right,alt:r.bottom}})()`);
const orta = async (q) => { const r = await kutu(q); return [r.x + r.en / 2, r.y + r.boy / 2]; };
const bas = async (q) => { await s.tikla(...(await orta(q))); await bekle(200); };
const gez = async (q) => { const [x, y] = await orta(q); await s.cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await bekle(200); };
const dokun = async (q) => { const [x, y] = await orta(q); await s.cmd('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await s.cmd('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await bekle(300); };
const acik = () => s.js(`document.querySelector('.arac-menusu')?.getAttribute('aria-label') ?? null`);
const odak = () => s.js(`(()=>{const e=document.activeElement;return e===document.body?null:e.dataset.menu ?? e.firstChild?.textContent ?? e.tagName})()`);
const sayfa = () => s.js(`document.querySelector('header.ust .sayfa input').value`);
const gorunen = () => s.js(`[...document.querySelectorAll('header.ust [data-menu]')].filter(b=>b.getClientRects().length).map(b=>b.dataset.menu)`);
/** Ctrl K listesi araçların tam listesidir; paneller ve araç olmayan komutlar çıkarılır. */
const butunAraclar = async () => {
  await tus('k', 75, 2); await bekle(200);
  const l = await s.js(`(()=>{const panel=new Set([...document.querySelectorAll('header.ust > .ikon[aria-pressed]')].map(b=>b.getAttribute('aria-label')));return [...document.querySelectorAll('.komutlar li')].map(li=>li.firstChild.textContent).filter(a=>!panel.has(a)&&!a.startsWith('Araç çubuğunu')&&a!=='Geri al'&&a!=='Yinele')})()`);
  await tus('Escape', 27);
  return l.sort();
};
/** Görünen bütün menüleri açıp öğelerini toplar; menü pencereye sığmıyor ya da sonuna kaydırılamıyorsa not eder. */
const menuleriGez = async () => {
  const araclar = [], gruplar = [], sigmayan = [];
  for (const m of await gorunen()) {
    await bas(dugme(m));
    const r = await s.js(`(()=>{const k=document.querySelector('.arac-menusu');const o=[...k.querySelectorAll('[role=menuitem]')];o.at(-1).scrollIntoView({block:'nearest'});const R=k.getBoundingClientRect(),son=o.at(-1).getBoundingClientRect();
      return {ad:k.getAttribute('aria-label'),o:o.map(b=>b.firstChild.textContent),g:[...k.querySelectorAll('[role=group]')].map(x=>x.getAttribute('aria-label')),
      icerde:R.left>=0&&R.top>=0&&R.right<=innerWidth&&R.bottom<=innerHeight&&son.bottom<=R.bottom+1&&son.right<=R.right+1&&k.scrollWidth<=k.clientWidth}})()`);
    araclar.push(...r.o); gruplar.push(...r.g); if (!r.icerde || r.ad !== m) sigmayan.push(m);
    await tus('Escape', 27);
  }
  return { araclar: araclar.sort(), gruplar, sigmayan };
};
/** Bar tek satır mı, parçalar pencerede mi, birbirine biniyor mu. Altına inen arama kutusu barın dışındadır. */
const duzen = () => s.js(`(()=>{const h=document.querySelector('header.ust'),H=h.getBoundingClientRect();
  const parca=[...h.querySelectorAll('.ikon, .menu-dugme, .sayfa, .yuzde, .komut, .dolu, .arama, .ayrac')].filter(e=>e.getClientRects().length&&!e.parentElement.closest('.arama'));
  const arama=h.querySelector('.arama'), inen=arama&&getComputedStyle(arama).position==='absolute';
  const l=parca.filter(e=>!(inen&&e===arama)).map(e=>({ad:e.getAttribute('aria-label')||e.textContent.trim()||e.className,r:e.getBoundingClientRect()}));
  const bozuk=[];
  for(const [i,a] of l.entries()){ if(a.r.left<0||a.r.right>innerWidth+.5||a.r.top<H.top-.5||a.r.bottom>H.bottom+.5) bozuk.push('dışarıda: '+a.ad);
    for(const b of l.slice(i+1)) if(Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)>.5&&Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)>.5) bozuk.push(a.ad+' / '+b.ad); }
  for(const e of parca) if(e.matches('.menu-dugme, .sayfa, .komut, .dolu')&&e.scrollWidth>e.clientWidth+1) bozuk.push('yazı taşıyor: '+e.textContent);
  if(H.height>52) bozuk.push('bar boyu '+H.height);
  if(h.scrollWidth>h.clientWidth) bozuk.push('yatay taşma '+(h.scrollWidth-h.clientWidth));
  if(inen){const a=arama.getBoundingClientRect(); if(a.left<0||a.right>innerWidth||a.top<H.bottom) bozuk.push('arama kutusu yerinde değil');}
  return bozuk})()`);
const boyut = async (en, boy = 860) => { await s.cmd('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: false }); await bekle(300); };
const tema = async (koyu) => { if ((await s.js(`document.documentElement.dataset.tema`)) !== (koyu ? 'koyu' : 'acik')) await bas(`document.querySelector('header.ust [aria-label$="temaya geç"]')`); };

try {
  await s.git('http://localhost:1427/?dosya=buyuk-kitap.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(800);
  bak('tek "Araçlar" düğmesi kalktı, iş sırasıyla gruplar', await gorunen(), ['Sayfalar', 'İşaretle', 'Ölç', 'İmzala', 'Düzen', 'Koru', 'Aktar', 'Görünüm']);

  // Her araca ulaşılır: menülerin toplamı Ctrl K'deki araç listesine eşit, hiçbiri iki yerde değil.
  const hepsi = await butunAraclar();
  const genis = await menuleriGez();
  console.log('      araç sayısı:', hepsi.length);
  bak('menülerde bütün araçlar, eksiksiz ve teksiz', genis.araclar, hepsi);
  bak('menüler pencereye sığar', genis.sigmayan, []);
  bak('Görünüm ve Belge grupları yerinde', ['Görünüm', 'Belge'].filter((g) => !genis.gruplar.includes(g)), []);

  // Nitelikler
  bak('kapalıyken', await s.js(`[...document.querySelectorAll('header.ust [data-menu]')].map(b=>b.getAttribute('aria-haspopup')+' '+b.getAttribute('aria-expanded')).every(x=>x==='menu false')`));
  await bas(dugme('Koru'));
  bak('açıkken aria-expanded', await s.js(`${dugme('Koru')}.getAttribute('aria-expanded')`), 'true');
  bak('menü role=menu, öğeler role=menuitem', await s.js(`document.querySelector('[role=menu][aria-label=Koru]').querySelectorAll('[role=menuitem]').length`), 4);
  bak('ad, kısayol ve ipucu', await s.js(`(()=>{const b=document.querySelector('.arac-menusu [role=menuitem]');return [b.firstChild.textContent,b.querySelector('kbd')?.textContent,b.title]})()`), ['Karart', 'R', 'Seçtiğin yeri dosyadan kalıcı olarak siler.']);
  const d = await kutu(dugme('Koru')), m = await kutu(`document.querySelector('.arac-menusu')`);
  bak('menü düğmenin hemen altında', [Math.abs(m.x - d.x) < 1, m.y >= d.alt && m.y - d.alt < 12], [true, true]);

  // Fare
  await bas(dugme('Koru')); bak('ikinci basış kapatır', await acik(), null);
  await bas(dugme('Sayfalar')); await gez(dugme('İşaretle')); bak('fareyle yan gruba geçilir', await acik(), 'İşaretle');
  await gez(dugme('Görünüm')); bak('Görünüm düğmesine de geçilir', await acik(), 'Görünüm');
  await s.tikla(640, 500); await bekle(200);
  bak('dışarı tıklayınca kapanır, odak düğmede', [await acik(), await odak()], [null, 'Görünüm']);
  await gez(dugme('Koru')); bak('menü kapalıyken üstünde gezmek açmaz', await acik(), null);
  await dokun(dugme('Sayfalar')); await dokun(dugme('Koru')); bak('dokunmayla yan gruba geçilir, kapanmaz', await acik(), 'Koru');
  await tus('Escape', 27);
  await tus('k', 75); await bas(dugme('İşaretle'));
  const r = await s.js(`(()=>{const b=document.querySelector('.sahne img').getBoundingClientRect();return [b.x+b.width/2,b.y+200]})()`);
  await s.surukle([r, [r[0] + 40, r[1] + 20], [r[0] + 80, r[1]]]); await bekle(600);
  bak('menüyü kapatan sürükleme sayfaya çizmez', [await acik(), await s.js(`document.querySelectorAll('.sekme i').length`)], [null, 0]);
  await tus('Escape', 27);
  await bas(dugme('Sayfalar')); await bas(`document.querySelector('header.ust .sayfa input')`);
  bak('barda başka yere tıklamak kapatır, odak oraya geçer', [await acik(), await s.js(`document.activeElement.getAttribute('aria-label')`)], [null, 'Sayfa']);
  await tus('Escape', 27); await s.js(`document.activeElement.blur()`);

  // Klavye
  const ilkSayfa = await sayfa();
  await s.js(`${dugme('Sayfalar')}.focus()`); await tus('Enter', 13);
  bak('Enter açar, ilk araca odaklanır', [await acik(), await odak()], ['Sayfalar', 'Sayfayı sola döndür']);
  await ok.asagi(); bak('aşağı ok', await odak(), 'Sayfayı sağa döndür');
  await ok.yukari(); await ok.yukari(); bak('yukarı ok başa sarar', await odak(), 'Böl');
  await ok.asagi(); bak('aşağı ok sona sarar', await odak(), 'Sayfayı sola döndür');
  await tus('End', 35); bak('End sona gider', await odak(), 'Böl');
  await tus('Home', 36); bak('Home başa gider', await odak(), 'Sayfayı sola döndür');
  await s.cek('ustbar-klavye.png');
  await ok.sag(); bak('sağ ok yan gruba', [await acik(), await odak()], ['İşaretle', 'Vurgula']);
  await ok.sol(); await ok.sol(); bak('sol ok baştan sona sarar', await acik(), 'Görünüm');
  await s.cek('ustbar-gorunum-menusu.png');
  await ok.sag(); bak('sağ ok sondan başa sarar', await acik(), 'Sayfalar');
  await tus('PageDown', 34); await tus('g', 71);
  bak('menü açıkken sayfa çevrilmez, harf kısayolu çalışmaz', [await sayfa(), await s.js(`!!document.querySelector('.sahne.gece')`), await acik()], [ilkSayfa, false, 'Sayfalar']);
  await tus('Escape', 27); bak('Escape kapatır, odak düğmeye döner', [await acik(), await odak()], [null, 'Sayfalar']);
  await ok.asagi(); bak('kapalı düğmede aşağı ok açar', await odak(), 'Sayfayı sola döndür');
  await tus('Escape', 27); await ok.yukari(); bak('yukarı ok sondan açar', await odak(), 'Böl');
  await tus('Tab', 9); bak('Tab kapatır', [await acik(), await odak()], [null, 'Sayfalar']);
  await ok.sag(); bak('menü kapalıyken sağ ok sayfa çevirir', +(await sayfa()), +ilkSayfa + 1);
  await ok.sol(); bak('sol ok geri döner', await sayfa(), ilkSayfa);
  await tus('Enter', 13); await tus('k', 75, 2);
  bak('Ctrl K menüyü kapatıp komutları açar', [await acik(), await s.js(`!!document.querySelector('.komutlar')`)], [null, true]);
  await tus('Escape', 27);
  await s.js(`${dugme('Görünüm')}.focus()`); await tus('Enter', 13); await tus('Enter', 13); await bekle(200);
  bak('Enter aracı çalıştırır, menü kapanır', [await acik(), await s.js(`!!document.querySelector('.sahne.gece')`), await odak()], [null, true, 'Görünüm']);
  await s.arac('Gündüz kâğıdı'); await bekle(200); bak('araç adı duruma göre yenilenir', await s.js(`!!document.querySelector('.sahne.gece')`), false);
  await s.arac('Yazdır'); await bekle(300); bak('Belge aracı penceresini açar', await s.js(`document.querySelector('.pencere')?.getAttribute('aria-label') ?? null`), 'Yazdır');
  await tus('Escape', 27);

  // Genişlikler: taşma yok, her araca yine ulaşılır. Arama kutusu hem kapalı hem açık, iki temada.
  // Uzun sürer; ikiye bölünüp yan yana koşabilir: node tools/ustbar.mjs acik | koyu
  for (const koyu of [false, true].filter((k) => !process.argv[2] || process.argv[2] === (k ? 'koyu' : 'acik'))) {
    await boyut(1280); await tema(koyu);
    for (const en of [1600, 1280, 1260, 1259, 1200, 1199, 1100, 1099, 1024, 1000, 999, 960, 959, 800, 799, 720]) {
      const belgede = [1600, 1280, 1024, 800].includes(en), t = koyu ? 'koyu' : 'acik';
      await boyut(en);
      for (const arama of [false, true]) {
        if (arama) { await bas(`document.querySelector('header.ust [aria-label=Ara]')`); await s.cmd('Input.insertText', { text: 'malzeme' }); await s.olana(`/\\d+\\/\\d+/.test(document.querySelector('.arama span')?.innerText)`); await bekle(400); }
        const ad = `${en}px ${t}${arama ? ' arama açık' : ''}`;
        bak(`${ad}: taşma ve binme yok`, await duzen(), []);
        if (belgede) await s.cek(`ustbar-${en}-${t}${arama ? '-arama' : ''}.png`);
        if (arama) await bas(`document.querySelector('header.ust [aria-label=Ara]')`);
      }
    }
  }
  await tema(false);
  // Kayıt yazısının en uzun hâliyle de sığar.
  for (const en of [1280, 1024, 999, 720]) {
    await boyut(en);
    // React'in metin düğümü yerinde kalsın diye yalnız verisi değiştirilip geri konur.
    const asil = await s.js(`(()=>{const d=document.querySelector('header.ust .dolu').firstChild,a=d.data;d.data='Kaydediliyor';return a})()`);
    bak(`${en}px "Kaydediliyor": taşma yok`, await duzen(), []);
    await s.js(`document.querySelector('header.ust .dolu').firstChild.data=${JSON.stringify(asil)}`);
  }
  for (const en of [1024, 800, 720]) {
    await boyut(en, 520);
    const r = await menuleriGez();
    bak(`${en}x520: bütün araçlar ulaşılır`, r.araclar, hepsi);
    bak(`${en}x520: menüler pencereye sığar`, r.sigmayan, []);
  }
  await boyut(800);
  bak('dar pencerede tek "Araçlar" menüsü', await gorunen(), ['Araçlar', 'Görünüm']);
  await bas(dugme('Araçlar')); await s.cek('ustbar-800-araclar-menusu.png');
  await ok.sag(); bak('dar pencerede de sağ ok yan menüye', await acik(), 'Görünüm');
  await boyut(1280); bak('pencere büyüyünce açık menü kapanır', await acik(), null);
  await bas(dugme('İşaretle')); await s.cek('ustbar-1280-isaretle-menusu.png'); await gez(dugme('Aktar')); await s.cek('ustbar-1280-aktar-menusu.png');
  await tus('Escape', 27); await tema(true); await bas(dugme('Sayfalar')); await s.cek('ustbar-1280-koyu-sayfalar-menusu.png');
  await boyut(800); await bas(dugme('Araçlar')); await s.cek('ustbar-800-koyu-araclar-menusu.png');
  await tus('Escape', 27); await s.arac('Parola koy'); await bekle(300);
  bak('dar pencerede de araç çalışır', await s.js(`document.querySelector('.pencere')?.getAttribute('aria-label') ?? null`), 'Parola koy');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('ustbar-hata.png'); }
bak('konsol temiz', s.hatalar, []);
console.log(hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
