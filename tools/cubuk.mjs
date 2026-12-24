// Araç çubuğu: sürükle, kenara yapış, kenar boyunca kaydır, hatırla; küçük pencerede taşma.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const s = await edge(); let hata = 0;
const bak = (ad, v, b) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const kutu = (q) => s.js(`(()=>{const r=document.querySelector('${q}').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height,r.left,r.top,r.right,r.bottom].map(Math.round)})()`);
const kenar = () => s.js(`document.querySelector('.araclar').dataset.kenar`);
const cek = async (x, y) => { const t = await kutu('.tutamak'); await s.surukle(Array.from({ length: 16 }, (_, i) => [t[0] + (x - t[0]) * i / 15, t[1] + (y - t[1]) * i / 15])); await bekle(250); };
const icinde = async () => { const c = await kutu('.araclar'), a = await kutu('.cubuk-alani'); return c[4] >= a[4] && c[5] >= a[5] && c[6] <= a[6] && c[7] <= a[7]; };
const elde = async (x, y) => { const t = await kutu('.tutamak'); return [Math.abs(t[0] - x) < 5, Math.abs(t[1] - y) < 5]; };
try {
  await s.git('http://localhost:1427/?dosya=tarama.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500);
  bak('ilk yer alt', await kenar(), 'alt'); await s.cek('cubuk-alt.png');
  await cek(1262, 300); bak('sağa yapışır', await kenar(), 'sag'); bak('dikey', (await kutu('.araclar')).slice(2, 4).reduce((e, b) => b > e), true); bak('tutamak imlecin hizasında', (await elde(0, 300))[1], true); await s.cek('cubuk-sag.png');
  await cek(1262, 420); bak('kenar boyunca kayar', [await kenar(), (await elde(0, 420))[1]], ['sag', true]);
  await cek(1262, 859); bak('köşede taşmaz', await icinde(), true);
  await cek(12, 400); bak('sola yapışır', await kenar(), 'sol'); await s.cek('cubuk-sol.png');
  await s.dugme('Vurgula').catch(() => s.js(`document.querySelectorAll('.araclar button')[1].click()`)); await bekle(300);
  bak('dikeyken araç çalışır', await s.js(`document.querySelectorAll('.araclar button')[1].getAttribute('aria-pressed')`), 'true');
  await s.dugme('İçindekiler'); await bekle(400); bak('panel açılınca panelin sağında', (await kutu('.araclar'))[4] > (await kutu('.cubuk-alani'))[4], true); await s.cek('cubuk-panel.png'); await s.dugme('İçindekiler');
  await s.git('http://localhost:1427/?dosya=tarama.pdf'); await s.olana(SAYFA_CIZILDI); bak('yeniden açınca hatırlar', await kenar(), 'sol');
  await cek(500, 100); bak('üste yapışır', await kenar(), 'ust'); bak('üstte tutamak imlecin hizasında', (await elde(500, 0))[0], true);
  await cek(1262, 700);
  await s.cmd('Emulation.setDeviceMetricsOverride', { width: 720, height: 520, deviceScaleFactor: 1, mobile: false }); await bekle(400);
  bak('en küçük pencerede taşmaz', await icinde(), true); await s.cek('cubuk-kucuk.png');
  const t = await kutu('.tutamak'); for (const c of [1, 2]) for (const type of ['mousePressed', 'mouseReleased']) await s.cmd('Input.dispatchMouseEvent', { type, x: t[0], y: t[1], button: 'left', clickCount: c });
  await bekle(300); bak('çift tık alta alır', await kenar(), 'alt'); bak('küçükte altta taşmaz', await icinde(), true);
} catch (e) { hata++; console.log('HATA ', e.message); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
