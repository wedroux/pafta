// Kâğıda basan taraf: derlenmiş programın baskı süreci "Microsoft Print to PDF"e basar, çıkan dosya özgün sayfayla ölçülür.
// Gerçek yazıcıya hiçbir şey gitmez. Windows varsayılan yazıcıyı kendisi yönetiyorsa bu baskılardan sonra varsayılanı sanal yazıcıya çevirir. Kullanım: node tools/yazici.mjs [pdf...]
import { spawn, execFileSync, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { basename } from 'node:path';
import { yerlestir } from '../src/yazdir/yerlesim.ts';
const yol = (u) => fileURLToPath(new URL('../' + u, import.meta.url)), D = yol('test/out/yazici/'); rmSync(D, { recursive: true, force: true }); mkdirSync(D, { recursive: true });
let hata = 0; const bak = (ad, v, b = true) => { const ok = JSON.stringify(v) === JSON.stringify(b); if (!ok) hata++; console.log(ok ? 'tamam' : 'HATA ', ad, ok ? '' : `beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(v)}`); };
const [W, H] = [595.28, 841.89], A4 = { id: 9, w: W, h: H, dikey: [0, 0, 0, 0], yatay: [0, 0, 0, 0] };
const ILK = { duzen: 'boyut', yon: 'oto', boyut: 'gercek', olcek: 100, posterOlcek: 200, ortusme: 5, kesimIzi: false, etiket: false, coklu: 2, sira: 'yatay', cerceve: false, cilt: 'sol', yuzler: 'iki', ters: false, ciftYuz: false };
const boy = (b) => { const t = Buffer.alloc(4); t.writeUInt32LE(b.length); return Buffer.concat([t, b]); };
const bas = (ad, pdf, yuzler, o = {}, dur) => new Promise((r) => {
  const cikti = D + ad + '.pdf', t = Date.now();
  const is = Buffer.from(JSON.stringify({ yazici: 'Microsoft Print to PDF', ad, kopya: 1, harmanla: true, gri: false, toner: false, resim: false, cift: 1, cikti, yuzler, ...o }));
  const p = spawn(process.env.PAFTA_EXE ?? yol('src-tauri/target/release/pafta.exe'), ['--yazdir'], { stdio: ['pipe', 'pipe', 'ignore'] }); let yazi = '';
  p.stdin.on('error', () => {}); p.stdout.on('data', (d) => (yazi += d)); p.stdin.write(boy(Buffer.alloc(0))); p.stdin.write(boy(Buffer.concat([boy(is), readFileSync(pdf)])));
  if (dur) setTimeout(() => p.stdin.end(), dur);
  p.on('close', async (kod) => { for (let i = 0; i < 40 && !dur && kod === 0 && !tamMi(cikti); i++) await new Promise((x) => setTimeout(x, 250)); r({ kod, yazi: yazi.trim().split(/\r?\n/), cikti, ms: Date.now() - t }); });
});
const tamMi = (f) => { try { return readFileSync(f).subarray(-1024).includes('%%EOF'); } catch { return false; } };
const PY = `
import pymupdf, sys, json
import numpy as np
from PIL import Image, ImageFilter
def ciz(d, i, z=1.5):
    p = d[i].get_pixmap(matrix=pymupdf.Matrix(z, z), alpha=False); return Image.frombytes('RGB', (p.width, p.height), p.samples)
def don(im, n): return im.rotate(-90 * n, expand=True)
is_ = json.load(open(sys.argv[1], encoding='utf-8')); a = pymupdf.open(is_['pdf']); b = pymupdf.open(is_['cikti']); z = 1.5; sonuc = {'sayfa': len(b), 'fark': [], 'cizim': sum(len(p.get_drawings()) for p in b), 'resim': sum(len(p.get_image_info()) for p in b), 'kagit': [[round(p.rect.width), round(p.rect.height)] for p in b]}
for i, y in enumerate(is_['yuzler'][:len(b)]):
    g = ciz(b, i, z); bek = Image.new('RGB', g.size, 'white')
    for r in y['yerler']:
        im = ciz(a, r['sayfa'], 3)
        if r.get('kesit'):
            k = r['kesit']; im = im.crop((round(k[0]*im.width), round(k[1]*im.height), round((k[0]+k[2])*im.width), round((k[1]+k[3])*im.height)))
        im = don(im, r['don']); x, u, w, h = [q * z for q in r['yer']]; im = im.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS); bek.paste(im, (round(x), round(u)))
    if is_.get('gri'): bek = bek.convert('L').convert('RGB')
    yum = lambda im: np.asarray(im.filter(ImageFilter.GaussianBlur(2.5)), float)
    f = np.abs(yum(g) - yum(bek)); ek = '-%d' % (i + 1); g.save(is_['cikti'][:-4] + ek + '.png'); bek.save(is_['cikti'][:-4] + ek + '-beklenen.png')
    sonuc['fark'].append(round(float(np.percentile(f, 99.9)), 1)); n = np.asarray(g, int); sonuc['renk'] = max(sonuc.get('renk', 0), int(np.abs(n[..., 0] - n[..., 2]).max())); sonuc['koyu'] = min(sonuc.get('koyu', 255), int(n.min()))
print(json.dumps(sonuc))`;
const olc = async (ad, pdf, yuzler, cikti, gri) => { const j = D + ad + '.json'; writeFileSync(j, JSON.stringify({ pdf, cikti, yuzler, gri })); return JSON.parse((await promisify(execFile)('python', ['-X', 'utf8', '-c', PY, j])).stdout); };
const olculer = (pdf) => JSON.parse(execFileSync('python', ['-X', 'utf8', '-c', 'import pymupdf,sys,json;print(json.dumps([[p.rect.width,p.rect.height] for p in pymupdf.open(sys.argv[1])]))', pdf], { encoding: 'utf8' })).map(([w, h], i) => ({ sira: i, no: i + 1, w, h }));
const SINIR = 45;
const dene = async (ad, pdf, sec, o, ek) => {
  const l = olculer(pdf).slice(0, 4), yuzler = yerlestir(l, () => A4, { ...ILK, ...sec }); const r = await bas(ad, pdf, yuzler, o);
  if (r.kod) { bak(ad, r.yazi); return null; }
  const m = await olc(ad, pdf, yuzler, r.cikti, o?.gri); bak(ad, [m.sayfa, m.fark.filter((f) => f > SINIR), r.yazi.length], [yuzler.length, [], yuzler.length]); console.log(`      ${r.ms} ms, fark ${m.fark}, ${m.cizim} çizim, ${m.resim} resim, ${Math.round(readFileSync(r.cikti).length / 1024)} KB, renk ${m.renk}, en koyu ${m.koyu}`); return m;
};
const T = yol('test/pdf/');
const kosu = (isler) => Promise.all([0, 1, 2, 3].map(async () => { while (isler.length) await isler.shift()(); }));
if (process.argv[2]) await kosu(process.argv.slice(2).map((f, i) => () => dene(`${i + 1} ${basename(f, '.pdf').slice(0, 20)}`, f, { boyut: 'sigdir' })));
else {
  const uc = olculer(T + 'cozumlu.pdf').slice(0, 1), tek = yerlestir(uc, () => A4, ILK);
  // Sanal yazıcı iş başına birkaç saniye bekletir; işler dörder dörder gider.
  const isler = [
    () => dene('yazilar', T + 'yazilar.pdf', {}), () => dene('cizim', T + 'cizim.pdf', {}), () => dene('y-word', T + 'y-word.pdf', {}), () => dene('y-web', T + 'y-web.pdf', { boyut: 'sigdir' }),
    () => dene('coklu', T + 'yazilar.pdf', { duzen: 'coklu', coklu: 4 }), () => dene('coklu2', T + 'cozumlu.pdf', { duzen: 'coklu' }), () => dene('kitapcik', T + 'yazilar.pdf', { duzen: 'kitapcik' }), () => dene('poster', T + 'cizim.pdf', { duzen: 'poster', posterOlcek: 150 }),
    async () => { const m = await dene('cizim olarak', T + 'y-word.pdf', {}); bak('yazı resim değil çizim gider', [m?.resim, m?.cizim > 100], [0, true]); },
    async () => bak('resim olarak yazdır', (await dene('resim', T + 'yazilar.pdf', {}, { resim: true }))?.cizim, 0),
    async () => bak('gri baskıda renk yok', (await dene('gri', T + 'yazilar.pdf', {}, { gri: true }))?.renk <= 3),
    async () => { const t = await bas('toner', T + 'yazilar.pdf', yerlestir(olculer(T + 'yazilar.pdf').slice(0, 1), () => A4, ILK), { toner: true }); bak('toner tasarrufu açık basar', (await olc('toner', T + 'yazilar.pdf', [{ yerler: [] }], t.cikti)).koyu > 60); }, // sanal yazıcı resmi JPEG yapar, ton biraz sapar
    async () => { const k = await bas('kopya', T + 'cozumlu.pdf', tek, { kopya: 3 }); bak('yazıcı çoğaltamazsa kopyayı biz basarız', [k.kod, k.yazi.length], [0, 3]); },
    async () => { const boz = D + 'bozuk.txt'; writeFileSync(boz, 'pdf değil'); const z = await bas('bozuk', boz, tek); bak('bozuk belge söylenir', [z.kod, z.yazi], [1, ['Belge baskıya hazırlanamadı.']]); console.log('      hazırlık', z.ms, 'ms'); },
    async () => { const n = await bas('yok', T + 'cizim.pdf', tek, { yazici: 'Olmayan yazıcı' }); bak('olmayan yazıcı söylenir', [n.kod, n.yazi], [1, ['“Olmayan yazıcı” yazıcısına ulaşılamadı.']]); console.log('      açılış', n.ms, 'ms'); },
    async () => { const e = await bas('durdur', T + 'buyuk-kitap.pdf', yerlestir(olculer(T + 'buyuk-kitap.pdf').slice(0, 300), () => A4, ILK), { resim: true }, 1500); bak('durdurulunca biter, yarım dosya kalmaz', [e.kod, e.yazi.at(-1), tamMi(e.cikti)], [1, 'Yazdırma durduruldu.', false]); },
  ];
  await kosu(isler);
}
console.log(hata ? `${hata} HATA` : 'HEPSİ TAMAM'); process.exit(hata ? 1 : 0);
