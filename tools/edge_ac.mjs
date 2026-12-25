// Kaydedilen dosyaları Edge'in kendi PDF görüntüleyicisinde açar (ekran dışında bir pencere).
import { copyFileSync } from 'node:fs'; import { fileURLToPath } from 'node:url';
import { baglan, bekle, CIKTI, edgeBaslat } from './cdp.mjs';
for (const [i, ad] of ['Çalışma ğüş', 'form-dolu'].entries()) {
  const port = 9790 + i, h = fileURLToPath(new URL(`edge${i}.pdf`, CIKTI)); copyFileSync(new URL(ad + '.pdf', CIKTI), h);
  const { kapat: bitir } = edgeBaslat('pafta-e-', [`--remote-debugging-port=${port}`, '--window-position=-3000,0', '--window-size=900,1000', '--disable-features=CalculateNativeWinOcclusion', 'file:///' + h.replaceAll('\\', '/')]);
  const s = await baglan(port); await bekle(5000); await s.cek(`edge${i}.png`); await bitir(s);
}
process.exit();
