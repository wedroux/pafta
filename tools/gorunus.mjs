// Onay için ekran görüntüleri: açılış ve okuma, açık ve koyu; bir de tarama ve not kontrolü.
import { edge, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const SON = JSON.stringify([{ yol: '/test/pdf/buyuk-kitap.pdf', ad: 'Malzeme Bilgisi - Ders Kitabı.pdf', sayfa: 214, toplam: 820, an: 1 }, { yol: 'b', ad: 'Mukavemet hafta 9 notları.pdf', sayfa: 12, toplam: 38, an: 1 }, { yol: 'c', ad: 'Termodinamik çıkmış sorular.pdf', sayfa: 3, toplam: 16, an: 1 }]);
await Promise.all([false, true].map(async (koyu) => {
  const s = await edge({ koyu }); const e = koyu ? 'koyu' : 'acik';
  await s.git('http://localhost:1427/'); await s.olana(`!!document.querySelector('.antet')`);
  await s.js(`localStorage.setItem('pafta-son',${JSON.stringify(SON)})`); await s.git('http://localhost:1427/'); await s.olana(`!!document.querySelector('.antet')`); await bekle(300);
  await s.cek(`acilis-${e}.png`);
  await s.git('http://localhost:1427/?dosya=buyuk-kitap.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(700);
  console.log(e, 'kaldığı sayfa:', await s.js(`document.querySelector('.sayfa input').value`));
  await s.dugme('İçindekiler'); await bekle(900); await s.cek(`okuma-${e}.png`);
  if (!koyu) {
    await s.git('http://localhost:1427/?dosya=tarama.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(600); await s.cek('tarama.png');
    await s.dugme('Not'); await s.tikla(700, 300); await bekle(700); await s.cmd('Input.insertText',{text:'Akma ile kopma farkı: sınavda çıkar, ğüşıöç'}); await bekle(900); await s.cek('not.png'); await s.tikla(1150,600); await bekle(400); await s.tikla(700,302); await bekle(500); console.log('not metni:', await s.js(`document.querySelector('.balon textarea')?.value`));
  }
  console.log(e, 'hata:', s.hatalar); await s.kapat();
}));
process.exit();
