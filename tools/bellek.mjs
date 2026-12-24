// Gerçek uygulamada büyük kitap: hız betiği ve süreç ağacının toplam belleği.
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const k = (y) => fileURLToPath(new URL('../' + y, import.meta.url));
const p = spawn(k('src-tauri/target/release/pafta.exe'), [k('test/pdf/buyuk-kitap.pdf')], { stdio: 'ignore', env: { ...process.env, PAFTA_TEST_KIMLIK: 'app.pafta.test', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9778 --enable-precise-memory-info --disable-features=CalculateNativeWinOcclusion' } });
const bitti = new Promise((r) => spawn(process.execPath, [k('tools/hiz.mjs'), '9778'], { stdio: 'inherit' }).on('exit', r));
await bitti;
const kod = `$a=Get-CimInstance Win32_Process; function Agac($i){ $i; $a | ? ParentProcessId -eq $i | % { Agac $_.ProcessId } }; $t=0; Agac ${p.pid} | % { $t+=(Get-Process -Id $_ -ErrorAction SilentlyContinue).PrivateMemorySize64 }; [math]::Round($t/1MB)`;
console.log('toplam bellek MB:', execFileSync('powershell.exe', ['-NoProfile', '-Command', kod]).toString().trim());
p.kill(); process.exit();
