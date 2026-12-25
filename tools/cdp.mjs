// Ekransız Edge'i ya da açık Pafta penceresini (port) süren küçük yardımcı.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
export const CIKTI = new URL('../test/out/', import.meta.url);
mkdirSync(CIKTI, { recursive: true });

/** Kapanan Edge dosyaları kısa süre kilitli tutabilir; birkaç saniye yeniden denenir. */
const sil = (yol) => { try { rmSync(yol, { recursive: true, force: true, maxRetries: 20, retryDelay: 50 }); } catch (h) { console.warn('profil silinemedi:', yol, h.code); } };
const yasiyor = (pid) => { try { process.kill(pid, 0); return true; } catch (h) { return h.code === 'EPERM'; } };

/** Dışarıdan öldürülen testler temizlik yapamaz. Adındaki süreç artık yoksa profil sahipsizdir: Edge'i kapatılır, klasörü silinir. */
function sahipsizleriSil() {
  const l = readdirSync(tmpdir()).filter((ad) => { const m = /^pafta-(?:e-)?(\d+)-\w{6}$/.exec(ad); return m && !yasiyor(+m[1]); });
  if (!l.length) return;
  const kod = `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -match '${l.join('|')}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`;
  spawnSync('powershell.exe', ['-NoProfile', '-Command', kod], { stdio: 'ignore' });
  for (const ad of l) sil(join(tmpdir(), ad));
}

/** Edge'i geçici profille açar. Profil `bitir` ile, test yarıda kalırsa süreç çıkarken silinir. */
export function edgeBaslat(onek, secenekler) {
  sahipsizleriSil();
  const profil = mkdtempSync(join(tmpdir(), `${onek}${process.pid}-`));
  const p = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [`--user-data-dir=${profil}`, '--no-first-run', ...secenekler], { stdio: 'ignore' });
  const kapandi = new Promise((r) => p.once('exit', r));
  const cikista = () => { p.kill(); sil(profil); };
  process.once('exit', cikista);
  const kapat = async (s) => {
    s.cmd('Browser.close').catch(() => {});
    await Promise.race([kapandi, bekle(3000)]);
    process.off('exit', cikista);
    cikista();
  };
  // Kaydedilen dosyalar kullanıcının İndirilenler klasörüne değil profile iner, onunla silinir.
  const indir = (s) => s.cmd('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profil });
  return { kapat, indir };
}

export async function edge({ koyu = false, en = 1280, boy = 860 } = {}) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const { kapat, indir } = edgeBaslat('pafta-', ['--headless=new', `--remote-debugging-port=${port}`, `--window-size=${en},${boy}`, 'about:blank']);
  const s = await baglan(port);
  await s.cmd('Emulation.setDeviceMetricsOverride', { width: en, height: boy, deviceScaleFactor: 1, mobile: false });
  await s.cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: koyu ? 'dark' : 'light' }] });
  await indir(s);
  s.kapat = () => kapat(s);
  return s;
}

export async function baglan(port) {
  let hedef;
  for (let i = 0; i < 100 && !hedef; i++) {
    hedef = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => null);
    if (!hedef) await bekle(150);
  }
  if (!hedef) throw new Error('Tarayıcıya bağlanılamadı');
  const ws = new WebSocket(hedef.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let n = 0; const bekleyen = new Map(); const hatalar = []; const dinle = {};
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { const b = bekleyen.get(d.id); bekleyen.delete(d.id); d.error ? b[1](new Error(d.error.message)) : b[0](d.result); }
    dinle[d.method]?.(d.params);
    if (d.method === 'Runtime.exceptionThrown') hatalar.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') hatalar.push(d.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  const cmd = (method, params = {}) => new Promise((r, j) => { bekleyen.set(++n, [r, j]); ws.send(JSON.stringify({ id: n, method, params })); });
  await cmd('Runtime.enable'); await cmd('Page.enable');
  const js = async (kod) => {
    const r = await cmd('Runtime.evaluate', { expression: kod, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'js hatası');
    return r.result.value;
  };
  const olana = async (kod, ms = 20000) => {
    const t = Date.now();
    while (Date.now() - t < ms) { const v = await js(kod).catch(() => null); if (v) return v; await bekle(30); }
    throw new Error('Zaman aşımı: ' + kod);
  };
  const fare = (type, x, y, o = {}) => cmd('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
  const surukle = async (yol) => {
    await cmd('Input.dispatchMouseEvent', { type: 'mouseMoved', x: yol[0][0], y: yol[0][1] });
    await fare('mousePressed', ...yol[0]);
    for (const q of yol.slice(1)) { await fare('mouseMoved', ...q); await bekle(8); }
    await fare('mouseReleased', ...yol.at(-1));
  };
  const tikla = async (x, y) => { await fare('mousePressed', x, y); await fare('mouseReleased', x, y); };
  const dugme = async (yazi) => {
    const k = await js(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>!b.disabled&&(b.getAttribute('aria-label')===${JSON.stringify(yazi)}||b.innerText.trim()===${JSON.stringify(yazi)}));if(!b)return null;const r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    if (!k) throw new Error('Düğme yok: ' + yazi);
    await tikla(...k);
  };
  const bas = async (key, vk, modifiers = 0) => { for (const type of ['keyDown', 'keyUp']) await cmd('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: vk, modifiers, ...(key === 'Enter' ? { text: '\r' } : {}) }); };
  /** Görünen bir öğenin ortası; gerekirse kaydırılır. */
  const orta = (q) => js(`(()=>{const e=${q};if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return r.width?[r.x+r.width/2,r.y+r.height/2]:null})()`);
  /** Üst bardaki menüleri (ve varsa konularını) sırayla açar, adı `ad` olan aracı gerçek fare tıklamasıyla seçer. Menüde yinelenmeyen araç Ctrl K'den çalıştırılır. */
  const arac = async (ad) => {
    const menuler = await olana(`(()=>{const l=[...document.querySelectorAll('header.ust [data-menu]')].filter(b=>b.getClientRects().length).map(b=>b.dataset.menu);return l.length&&l})()`);
    for (const m of menuler) {
      await tikla(...await orta(`document.querySelector('header.ust [data-menu="${m}"]')`));
      await olana(`!!document.querySelector('.arac-menusu[aria-label="${m}"]')`, 3000);
      for (const konu of await js(`(l=>l.length?l:[null])([...document.querySelectorAll('.arac-menusu [data-konu]')].map(b=>b.dataset.konu))`)) {
        if (konu) { await tikla(...await orta(`document.querySelector('.arac-menusu [data-konu="${konu}"]')`)); await olana(`!!document.querySelector('.arac-menusu [role=menu][aria-label="${konu}"]')`, 3000); }
        const k = await orta(`[...document.querySelectorAll('.arac-menusu [role=menuitem]:not([data-konu])')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)})`);
        if (k) return tikla(...k);
      }
      await bas('Escape', 27);
      await olana(`!document.querySelector('.arac-menusu')`, 3000);
    }
    await bas('k', 75, 2); await olana(`!!document.querySelector('.komutlar li')`, 3000);
    const k = await orta(`[...document.querySelectorAll('.komutlar li')].find(b=>b.firstChild.textContent===${JSON.stringify(ad)})`);
    if (k) return tikla(...k);
    throw new Error('Araç yok: ' + ad);
  };
  const cek = async (ad) => writeFileSync(new URL(ad, CIKTI), Buffer.from((await cmd('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  const git = async (url) => { await cmd('Page.navigate', { url: url.replace(':1427', `:${process.env.PAFTA_PORT ?? 1427}`) }); await bekle(200); };
  return { cmd, js, olana, surukle, tikla, dugme, arac, bas, cek, git, hatalar, dinle };
}

/** İlk gerçek sayfa resmi ekrana gelene kadar bekler. */
export const SAYFA_CIZILDI = `(()=>{const c=[...document.querySelectorAll('.sahne img, .sahne canvas')].find(x=>x.getBoundingClientRect().width>200&&(x.tagName==='CANVAS'||x.complete&&x.naturalWidth));return c?performance.now():0})()`;
