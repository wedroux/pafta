// Kaydedilen dosyaları Edge'in kendi PDF görüntüleyicisinde açar (ekran dışında bir pencere).
import { spawn } from 'node:child_process'; import { copyFileSync, mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { baglan, bekle, CIKTI } from './cdp.mjs';
for (const [i, ad] of ['Çalışma ğüş', 'form-dolu'].entries()) {
  const port = 9790 + i, h = fileURLToPath(new URL(`edge${i}.pdf`, CIKTI)); copyFileSync(new URL(ad + '.pdf', CIKTI), h);
  const p = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'pafta-e-'))}`, '--no-first-run', '--window-position=-3000,0', '--window-size=900,1000', '--disable-features=CalculateNativeWinOcclusion', 'file:///' + h.replaceAll('\\', '/')], { stdio: 'ignore' });
  const s = await baglan(port); await bekle(5000); await s.cek(`edge${i}.png`); await s.cmd('Browser.close').catch(() => {}); p.kill();
}
process.exit();
