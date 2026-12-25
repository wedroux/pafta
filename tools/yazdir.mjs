// Yazdırma penceresi: yerleşim hesabı (sayılarla), arayüz ve önizleme. Kâğıda basan taraf: tools/yazici.mjs.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
import { yerlestir, uyanKagit } from '../src/yazdir/yerlesim.ts';
const s = await edge({ koyu: process.argv.includes('koyu') }); let hata = 0;
const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
// ---- Hesap ----
const [W, H] = [595.28, 841.89], P = 12;
const A4 = { id: 9, w: W, h: H, dikey: [P, P, P, P], yatay: [P, P, P, P] };
const ILK = { duzen: 'boyut', yon: 'oto', boyut: 'daralt', olcek: 100, posterOlcek: 200, ortusme: 5, kesimIzi: false, etiket: false, coklu: 2, sira: 'yatay', cerceve: false, cilt: 'sol', yuzler: 'iki', ters: false, ciftYuz: false };
const dik = (n, w = W, h = H) => Array.from({ length: n }, (_, i) => ({ sira: i, no: i + 1, w, h }));
const y = (l, o = {}) => yerlestir(l, () => A4, { ...ILK, ...o });
const yuv = (l) => l.map((x) => Math.round(x * 10) / 10);
const icinde = (yz) => yz.every((k) => k.yerler.every(({ yer: [a, b, w, h] }) => a >= k.pay[0] - 0.01 && b >= k.pay[1] - 0.01 && a + w <= k.w - k.pay[2] + 0.01 && b + h <= k.h - k.pay[3] + 0.01));
bak('gerçek boyut tam oturur', yuv(y(dik(1), { boyut: 'gercek' })[0].yerler[0].yer), [0, 0, 595.3, 841.9]);
bak('büyükse daralt basılan alana sığar', [icinde(y(dik(1))), Math.round(y(dik(1))[0].olcek * 1000)], [true, 960]);
bak('küçük sayfa daraltmada büyümez', y(dik(1, 300, 400))[0].olcek, 1);
bak('sığdır küçük sayfayı büyütür', y(dik(1, 300, 400), { boyut: 'sigdir' })[0].olcek > 1.8);
bak('özel ölçek ortada', yuv(y(dik(1), { boyut: 'ozel', olcek: 50 })[0].yerler[0].yer), [148.8, 210.5, 297.6, 420.9]);
bak('kâğıttan taşan uyarılır', [y(dik(1, 900, 1200), { boyut: 'gercek' })[0].kesildi, y(dik(1), { boyut: 'gercek' })[0].kesildi], [true, false]);
bak('yatay sayfa kâğıdı çevirir, zorlanınca çevirmez', [y(dik(1, H, W))[0].yatay, y(dik(1, H, W), { yon: 'dikey' })[0].yatay], [true, false]);
bak('kâğıt boydan bulunur, yan da olsa', uyanKagit({ w: H + 2, h: W }, [{ id: 1, w: 612, h: 792 }, A4])?.id, 9);
const sayfalari = (l) => l.map((k) => k.yerler.map((x) => x.sayfa + 1));
bak('sondan başla', sayfalari(y(dik(3), { ters: true })), [[3], [2], [1]]);
bak('iki yüzde sondan başlayınca ön arka bozulmaz', sayfalari(y(dik(3), { ters: true, ciftYuz: true })), [[3], [], [1], [2]]);
for (const n of [2, 4, 6, 9, 16]) { const l = y(dik(17), { duzen: 'coklu', coklu: n }); bak(`çoklu ${n}`, [l.length, l[0].yatay, icinde(l), l.flatMap((k) => k.yerler).length], [Math.ceil(17 / n), [2, 6].includes(n), true, 17]); }
const sira = (o) => { const l = y(dik(4), { duzen: 'coklu', coklu: 4, sira: o })[0].yerler; return [...l].sort((a, b) => Math.round(a.yer[1] - b.yer[1]) || a.yer[0] - b.yer[0]).map((x) => x.sayfa + 1).join(''); };
bak('sayfa sıraları', ['yatay', 'yatay-ters', 'dikey', 'dikey-ters'].map(sira), ['1234', '2143', '1324', '3142']);
bak('çokluda yan sayfa döner', y(dik(2, H, W), { duzen: 'coklu', yon: 'yatay' })[0].yerler.map((x) => x.don), [1, 1]);
const kit = (n, o) => sayfalari(y(dik(n), { duzen: 'kitapcik', ...o }));
bak('kitapçık 8', kit(8), [[8, 1], [2, 7], [6, 3], [4, 5]]); bak('kitapçık 6, boşlar sonda', kit(6), [[1], [2], [6, 3], [4, 5]]);
bak('kitapçık yalnız ön ve arka', [kit(8, { yuzler: 'on' }), kit(8, { yuzler: 'arka' })], [[[8, 1], [6, 3]], [[2, 7], [4, 5]]]); bak('sağdan cilt', kit(4, { cilt: 'sag' }), [[1, 4], [3, 2]]);
bak('kitapçık içinde kalır', icinde(y(dik(8), { duzen: 'kitapcik' })));
for (const [ad, o] of [['poster %200', {}], ['poster %150 örtüşmesiz', { posterOlcek: 150, ortusme: 0 }], ['poster izli', { posterOlcek: 300, kesimIzi: true, etiket: true, ortusme: 10 }]]) {
  const l = y(dik(1), { duzen: 'poster', ...o }), e = (o.posterOlcek ?? 200) / 100;
  // Parçalar sayfanın her yerini örter ve hepsi aynı ölçektedir.
  let acik = 0; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const [a, b] = [(i + 0.5) / 60, (j + 0.5) / 60]; if (!l.some((k) => k.yerler.some(({ kesit: [x, z, w, h] }) => a >= x - 1e-9 && a <= x + w + 1e-9 && b >= z - 1e-9 && b <= z + h + 1e-9))) acik++; }
  bak(ad, [acik, icinde(l), l.every((k) => k.yerler.every(({ kesit, yer }) => Math.abs(yer[2] / kesit[2] / W - e) < 1e-6 && Math.abs(yer[3] / kesit[3] / H - e) < 1e-6))], [0, true, true]); console.log('      kâğıt:', l.length, l[0].yatay ? 'yatay' : 'dikey');
}
// ---- Arayüz ----
const tus = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await s.cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); await bekle(200); };
const P_ = `document.querySelector('.pencere.yazdir')`;
const sec = (ad) => s.js(`[...${P_}.querySelectorAll('[role=radio]')].find(b=>b.innerText===${JSON.stringify(ad)}).click()`).then(() => bekle(150));
const onay = (ad) => s.js(`[...${P_}.querySelectorAll('.onay')].find(b=>b.innerText.trim()===${JSON.stringify(ad)}).querySelector('input').click()`).then(() => bekle(150));
const secKutu = (ad, d) => s.js(`(()=>{const e=${P_}.querySelector('select[aria-label="${ad}"]')??[...${P_}.querySelectorAll('.alan')].find(a=>a.querySelector('span')?.innerText==='${ad}').querySelector('select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,${JSON.stringify(d)});e.dispatchEvent(new Event('change',{bubbles:true}))})()`).then(() => bekle(350));
const yaz = async (q, t) => { await s.js(`(()=>{const e=${q};e.focus();e.select()})()`); await s.cmd('Input.insertText', { text: t }); await bekle(200); };
const alt = () => s.js(`[...${P_}.querySelectorAll('.yz-onizleme p')].at(-1).innerText.replace(/\\s+/g,' ')`);
const ac = async (d) => { await s.git('http://localhost:1427/?dosya=' + d); await s.olana(SAYFA_CIZILDI); await bekle(500); await pencereAc(); };
const pencereAc = async () => { await tus('p', 80, 2); await s.olana(`!!${P_}?.querySelector('.kagit-yuzu image')`); await bekle(250); };
const basilan = async () => { await tus('Enter', 13); await s.olana(`!!globalThis.__baski||!!${P_}?.querySelector('.hata')`); const r = await s.js(`globalThis.__baski&&{...__baski.is,bas:new TextDecoder('latin1').decode(__baski.pdf.slice(0,5))}`); await s.js('globalThis.__baski=undefined'); await bekle(200); return r; };
try {
  await s.git('http://localhost:1427/?dosya=tablet.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500); await s.js(`localStorage.removeItem('pafta-yazdir')`);
  await s.cek('yazdir-bar.png'); await s.dugme('Yazdır'); await s.olana(`!!${P_}?.querySelector('.kagit-yuzu image')`); await bekle(400);
  bak('üst bardaki simge pencereyi açar', await s.js(`${P_}.querySelector('strong').innerText`), 'Yazdır');
  await s.cek('yazdir.png'); bak('ilk hâl', await alt(), '1 / 3 %96 3 kâğıt');
  await sec('Seçtiklerim'); await yaz(`${P_}.querySelector('[aria-label="Sayfa aralığı"]')`, '9'); bak('olmayan sayfa söylenir, basılmaz', [await s.js(`${P_}.querySelector('.hata').innerText`), await s.js(`${P_}.querySelector('.dolu').disabled`)], ['Bu belgede 3 sayfa var.', true]);
  await yaz(`${P_}.querySelector('[aria-label="Sayfa aralığı"]')`, '1-2'); let r = await basilan();
  bak('basılan iş', [r?.yazici, r?.yuzler.length, r?.yuzler[0].kagit, r?.cift, r?.kopya, r?.gri, r?.bas], ['Deneme Lazer', 2, 9, 1, 1, false, '%PDF-']);
  bak('bildirim', await s.js(`document.querySelector('.bildirim').innerText`), 'Yazıcıya gönderildi'); await tus('g', 71); bak('yazdırınca kısayollar yaşar', await s.js(`!!document.querySelector('.sahne.gece')`)); await tus('g', 71);
  // Seçenekler
  await pencereAc(); await onay('Sondan başla'); await onay('Kâğıdın iki yüzüne'); await sec('Yalnız belge'); await yaz(`${P_}.querySelector('.sayi input')`, '3'); bak('kâğıt sayısı', await alt(), '1 / 4 %96 6 kâğıt'); r = await basilan();
  bak('iki yüz, kopya, ters', [r.cift, r.kopya, r.harmanla, r.yuzler.map((k) => k.yerler.map((x) => x.sayfa))], [2, 3, true, [[2], [], [0], [1]]]);
  await pencereAc(); bak('iki yüz hatırlanır, sayfa seçimi hatırlanmaz', [await s.js(`[...${P_}.querySelectorAll('.onay')].filter(x=>x.querySelector(':checked')).map(x=>x.innerText.trim())`), await s.js(`${P_}.querySelector('[aria-label=Sayfalar] [aria-checked=true]').innerText`)], [['Gri tonlama', 'Kâğıdın iki yüzüne'], 'Tümü']);
  await s.js(`[...${P_}.querySelectorAll('button')].find(x=>x.innerText==='Özellikler').click()`); await bekle(500); bak('Özellikler penceresinin seçtikleri alınır', [await s.js(`${P_}.querySelectorAll('select')[1].selectedOptions[0].text`), await s.js(`${P_}.querySelector('.sayi input').value`)], ['A5', '2']);
  await secKutu('Yazıcı', 'Deneme PDF'); await bekle(300); bak('iki yüze basamayan yazıcı', await s.js(`[...${P_}.querySelectorAll('.onay')].find(x=>x.innerText.trim()==='Kâğıdın iki yüzüne').querySelector('input').disabled`)); r = await basilan(); bak('dosyaya basan yazıcı yer sorar', [r.cikti, r.cift, r.gri], ['C:\\deneme.pdf', 1, false]);
  // Yerleşimler
  await ac('yazilar.pdf'); await secKutu('Yazıcı', 'Deneme Lazer'); await secKutu('Kâğıt', '9');
  for (const [ad, dosya] of [['Poster', 'poster'], ['Çoklu', 'coklu'], ['Kitapçık', 'kitapcik']]) { await sec(ad); if (ad === 'Poster') { await onay('Kesim izi'); await onay('Etiket'); } if (ad === 'Çoklu') { await sec('4'); await onay('Sayfa çerçevesi'); } await bekle(500); await s.cek(`yazdir-${dosya}.png`); console.log('      ' + ad, await alt()); }
  r = await basilan(); bak('kitapçık kısa kenardan çevrilir', [r.cift, r.yuzler.every((k) => k.yatay)], [3, true]);
  await ac('cizim.pdf'); await s.cek('yazdir-cizim.png'); console.log('      çizim', await alt()); await sec('Görünen yer'); await bekle(500); await s.cek('yazdir-gorunen.png'); r = await basilan(); bak('görünen yer kesitle gider', r.yuzler[0].yerler[0].kesit?.length, 4);
  // Küçük pencere: taşma yok
  await s.cmd('Emulation.setDeviceMetricsOverride', { width: 720, height: 520, deviceScaleFactor: 1, mobile: false }); await pencereAc(); await bekle(300); await s.cek('yazdir-720.png');
  bak('küçük pencereye sığar', await s.js(`(()=>{const p=${P_},r=p.getBoundingClientRect(),f=p.querySelector('.dolu').getBoundingClientRect();return [r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,f.bottom<=r.bottom,p.scrollWidth<=p.clientWidth,p.querySelector('.kagit-yuzu').getBoundingClientRect().height>90]})()`), [true, true, true, true]);
  await tus('Escape', 27); await s.cmd('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await s.dugme('Açılış'); await bekle(300); await s.js(`globalThis.__secilecek=['/test/pdf/form.pdf']`); await s.dugme('Yazdır'); await s.olana(`${P_}?.querySelector('strong')?.innerText==='Yazdır'`); bak('açılıştaki kısa iş belgeyi açıp başlar', await s.js(`document.querySelector('.sekme[data-secili=true]').innerText.trim()`), 'form');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('yazdir-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
