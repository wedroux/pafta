// Küçültmenin üç düzeyi: boyut sırası ve metnin korunması. Fotoğraflı örnek burada üretilir.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { edge, bekle, SAYFA_CIZILDI, CIKTI } from './cdp.mjs';
const py = (k) => execFileSync('python', ['-X', 'utf8', '-c', k], { encoding: 'utf8', cwd: CIKTI }).trim();
py(`import pymupdf,io,random\nfrom PIL import Image,ImageFilter\nd=pymupdf.open();p=d.new_page()\nim=Image.effect_noise((2400,1800),90).convert('RGB').filter(ImageFilter.GaussianBlur(3));b=io.BytesIO();im.save(b,'JPEG',quality=95)\np.insert_image((50,100,350,325),stream=b.getvalue());p.insert_text((50,60),'Küçültme örneği Isparta',fontfile='../../public/yazi/LiberationSans-Regular.ttf',fontname='L');d.save('foto.pdf')`);
const s = await edge(); let hata = 0; const boy = {};
try {
  for (const duzey of ['Hafif', 'Orta', 'Güçlü']) {
    await s.git('http://localhost:1427/?dosya=../out/foto.pdf'); await s.olana(SAYFA_CIZILDI); await bekle(500);
    await s.js(`(()=>{const a=URL.createObjectURL;URL.createObjectURL=(b)=>{if(b.type==='application/pdf')b.arrayBuffer().then(x=>globalThis.__k=btoa(new Uint8Array(x).reduce((s,c)=>s+String.fromCharCode(c),'')));return a.call(URL,b)}})()`);
    await s.dugme('Araçlar'); await bekle(200); await s.js(`[...document.querySelectorAll('.arac-menusu button')].find(b=>b.innerText.startsWith('Dosyayı küçült')).click()`); await bekle(300);
    await s.dugme(duzey); await s.js(`document.querySelector('.pencere .dolu').click()`);
    await s.olana(`document.querySelector('.sekme[data-secili=true]')?.innerText.includes('küçük')`); await s.olana(SAYFA_CIZILDI); await bekle(300);
    await s.dugme('Kaydet'); await s.olana(`!!globalThis.__k`);
    const v = Buffer.from(await s.js('__k'), 'base64'); writeFileSync(new URL(`kucuk-${duzey}.pdf`, CIKTI), v); boy[duzey] = v.length;
    const m = py(`import pymupdf;d=pymupdf.open('kucuk-${duzey}.pdf');i=d[0].get_images()[0];print(d[0].get_text().strip().replace(chr(160),' '),i[2],i[3],d.is_repaired)`);
    const ok = m.startsWith('Küçültme örneği Isparta') && m.endsWith('False'); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', duzey, v.length, m);
  }
  const sira = boy.Hafif > boy.Orta && boy.Orta > boy['Güçlü']; if (!sira) hata++; console.log(sira ? 'tamam' : 'HATA ', 'boyut sırası');
} catch (e) { hata++; console.log('HATA ', e.message); await s.cek('kucult-hata.png'); }
console.log('konsol:', s.hatalar, hata ? `${hata} HATA` : 'HEPSİ TAMAM'); await s.kapat(); process.exit(hata ? 1 : 0);
