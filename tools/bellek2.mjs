import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { baglan, bekle, SAYFA_CIZILDI } from './cdp.mjs';
const k = (y) => fileURLToPath(new URL('../' + y, import.meta.url));
const dosya = process.argv[2]; const port = 9779 + (dosya ? 1 : 0);
const p = spawn(k('src-tauri/target/release/pafta.exe'), dosya ? [k('test/pdf/' + dosya)] : [], { stdio: 'ignore', env: { ...process.env, PAFTA_TEST_KIMLIK: 'app.pafta.test', WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --disable-features=CalculateNativeWinOcclusion` } });
const s = await baglan(port);
const olc = (ad) => console.log(ad, execFileSync('powershell.exe', ['-NoProfile', '-Command', `$a=Get-CimInstance Win32_Process; function Agac($i){ $i; $a | ? ParentProcessId -eq $i | % { Agac $_.ProcessId } }; (Agac ${p.pid} | % { $i=$_; $c=($a | ? ProcessId -eq $i).CommandLine; $t=if($c -match '--type=([a-z-]+)'){$matches[1]}else{'ana'}; $t+' '+[math]::Round((Get-Process -Id $i -EA 0).PrivateMemorySize64/1MB) }) -join ', '`]).toString().trim());
if (dosya) { await s.olana(SAYFA_CIZILDI); await bekle(1500); olc('açılınca:'); 
 for (let i = 0; i < 100; i++) { s.cmd('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 640, y: 400, deltaX: 0, deltaY: 300 }); await bekle(16); } await bekle(1000); olc('kaydırınca:'); await bekle(9000); olc('10 sn sonra:');
} else { await bekle(2500); olc('boş açılış:'); }
p.kill(); process.exit();
