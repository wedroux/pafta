// Sahibinin kısıtladığı belgede küçültme ve form düzleştirme kısıtı sessizce kaldırmaz.
import { execFileSync } from 'node:child_process';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';
execFileSync('python', ['-X', 'utf8', '-c', `import pymupdf as f
d=f.open();p=d.new_page();p.insert_text((60,80),'kisitli');w=f.Widget();w.field_name='a';w.field_type=f.PDF_WIDGET_TYPE_TEXT;w.rect=f.Rect(60,120,300,144);w.field_value='x';p.add_widget(w)
d.save('kisitli-form.pdf',encryption=f.PDF_ENCRYPT_AES_256,owner_pw='sahip',user_pw='',permissions=f.PDF_PERM_PRINT)`], { cwd: CIKTI });
const s = await edge(); let hata = 0;
try {
  await s.git('http://localhost:1427/?dosya=../out/kisitli-form.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500);
  if (!(await s.js(`!!document.querySelector('.arac-menusu')`))) await s.dugme('Araçlar'); await bekle(200);
  for (const ad of ['Dosyayı küçült', 'Formu düz sayfaya çevir']) {
    if (!(await s.js(`!!document.querySelector('.arac-menusu')`))) { await s.dugme('Araçlar'); await bekle(200); }
    await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)}).click()`); await bekle(400);
    await s.js(`document.querySelector('.pencere .dolu')?.click()`); await bekle(1500);
    const m = await s.js(`(document.querySelector('.pencere .hata')?.innerText ?? '') + '|' + (document.querySelector('.bildirim')?.innerText ?? '') + '|' + document.querySelectorAll('.sekme').length`);
    const ok = /kısıtlanmış/.test(m) && m.endsWith('|1'); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, m);
    await s.js(`[...document.querySelectorAll('.pencere button')].find(b=>b.innerText==='Vazgeç')?.click()`); await bekle(300);
  }
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('kisit-hata.png'); }
console.log(hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
