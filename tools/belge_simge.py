"""PDF dosyalarının Windows simgesi. Her boyut ayrı çizilir; harfler ve kenarlar tam piksele oturur.
python tools/belge_simge.py  ->  src-tauri/icons/belge.ico ve test/out/simge/*.png"""
from pathlib import Path
from PIL import Image, ImageDraw
from math import cos, radians, sin
import io, struct

KOK = Path(__file__).resolve().parent.parent
CIKTI = KOK / "test/out/simge"
CIKTI.mkdir(parents=True, exist_ok=True)
K = 8  # kenar yumuşatma için büyütme

MUREKKEP, KAGIT, KIVRIM = (29, 43, 40, 255), (250, 252, 250, 255), (176, 196, 188, 255)
ETIKET, HARF, CIZGI = (201, 58, 32, 255), (255, 255, 255, 255), (47, 125, 106)

# boyut: kâğıt (sol, sağ), kıvrım, kenar, etiket (üst, alt), harf (en, boy, dikey kalınlık, yatay kalınlık, ara)
OLCU = {
    16: ((2, 14), 4, 1, (6, 14), (4, 6, 1, 1, 1)),
    20: ((3, 17), 5, 1, (8, 18), (5, 7, 2, 1, 1)),
    24: ((3, 21), 6, 1, (10, 21), (6, 7, 2, 1, 1)),
    32: ((4, 28), 8, 1, (13, 28), (8, 9, 2, 2, 2)),
    40: ((5, 35), 10, 1, (17, 35), (10, 12, 3, 2, 2)),
    48: ((6, 42), 12, 2, (20, 42), (12, 14, 3, 3, 3)),
    64: ((8, 56), 16, 2, (27, 56), (16, 19, 4, 4, 4)),
    96: ((12, 84), 24, 3, (41, 84), (24, 29, 6, 6, 6)),
    128: ((16, 112), 32, 4, (54, 112), (32, 38, 8, 8, 8)),
    256: ((32, 224), 64, 7, (108, 224), (64, 76, 16, 16, 16)),
}


# Küçük boylarda harfler elle, piksel piksel.
MINIK = {
    16: ("1110 1001 1001 1110 1000 1000", "1110 1001 1001 1001 1001 1110", "1111 1000 1110 1000 1000 1000"),
    20: ("11110 11011 11011 11110 11000 11000 11000", "11110 11011 11011 11011 11011 11011 11110", "1111 1100 1100 1110 1100 1100 1100"),
    24: ("111110 110011 110011 111110 110000 110000 110000", "111110 110011 110011 110011 110011 110011 111110", "111111 110000 110000 111110 110000 110000 110000"),
}


def harf(d, tur, x, y, en, boy, dik, yat):
    """P, D ve F: teknik resim yazısı gibi düz gövde, yuvarlak dış köşe."""
    r = lambda a, b, c, e: d.rectangle((a * K, b * K, c * K - 1, e * K - 1), fill=HARF)
    if tur == "F":
        r(x, y, x + dik, y + boy)
        r(x, y, x + en, y + yat)
        orta = y + (boy - yat) // 2
        r(x, orta, x + en - max(1, en // 8), orta + yat)
        return
    alt = y + boy if tur == "D" else y + (boy - yat) // 2 + yat + (1 if boy % 2 == 0 and boy < 12 else 0)
    if tur == "P":
        r(x, y, x + dik, y + boy)
    yari = min((alt - y) / 2, en * 0.55)
    sag_yuvarlak(d, x, y, x + en, alt, yari, HARF)
    sag_yuvarlak(d, x + dik, y + yat, x + en - dik, alt - yat, max(0, yari - dik), ETIKET)


def sag_yuvarlak(d, x0, y0, x1, y1, r, renk):
    """Sağ köşeleri yuvarlak dikdörtgen (P ve D'nin karnı)."""
    yay = lambda cx, cy, b: [(cx + r * cos(radians(a)), cy + r * sin(radians(a))) for a in range(b, b + 91, 5)]
    n = [(x0, y0), *yay(x1 - r, y0 + r, -90), *yay(x1 - r, y1 - r, 0), (x0, y1)]
    d.polygon([(min(a * K, x1 * K - 1), min(b * K, y1 * K - 1)) for a, b in n], fill=renk)


def satirlar_ciz(d, n, x0, y0, x1, y1):
    """Etiketin üstünde yazı satırları; sonuncusunun altı kırmızı kalemle çizilmiş."""
    kal = {32: 1, 40: 1, 48: 2, 64: 2, 96: 3, 128: 4, 256: 8}[n]
    a, ar = x0 + round(n * 0.08), max(kal + 1, round((y1 - y0) / 5))
    y = y0 + ar - (n < 48)
    for i, (sag, renk) in enumerate(((x1 - round(n * 0.02), MUREKKEP), (x1 - round(n * 0.02), MUREKKEP), (x1 + round(n * 0.1), ETIKET))):
        d.rectangle((a * K, (y + i * ar) * K, sag * K - 1, (y + i * ar + kal) * K - 1), fill=renk)


def ciz(n):
    (sol, sag), kiv, ken, (eust, ealt), (en, boy, dik, yat, ara) = OLCU[n]
    im = Image.new("RGBA", (n * K, n * K), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    P = lambda *p: [(a * K - (a > n / 2), b * K - (b > n / 2)) for a, b in p]
    d.polygon(P((sol, 0), (sag - kiv, 0), (sag, kiv), (sag, n), (sol, n)), fill=MUREKKEP)
    i = ken
    c = ken * 0.42  # eğik kenarda çizgi kalınlığı eşit kalsın
    d.polygon(P((sol + i, i), (sag - kiv - c, i), (sag - i, kiv + c), (sag - i, n - i), (sol + i, n - i)), fill=KAGIT)

    if n >= 40:  # milimetrik kâğıt: yalnız görünebildiği boyda
        kat = Image.new("RGBA", im.size, (0, 0, 0, 0))
        g = ImageDraw.Draw(kat)
        adim = {40: 5, 48: 6, 64: 8, 96: 6, 128: 8, 256: 8}[n]
        kalin = max(1, n // 128)
        for s, x in enumerate(range(sol + i + adim, sag - i, adim)):
            g.rectangle((x * K, i * K, (x + kalin) * K - 1, (n - i) * K - 1), fill=(*CIZGI, 90 if n < 96 or s % 4 == 3 else 38))
        for s, y in enumerate(range(i + adim, n - i, adim)):
            g.rectangle(((sol + i) * K, y * K, (sag - i) * K - 1, (y + kalin) * K - 1), fill=(*CIZGI, 90 if n < 96 or s % 4 == 3 else 38))
        maske = Image.new("L", im.size, 0)
        ImageDraw.Draw(maske).polygon(P((sol + i, i), (sag - kiv - c, i), (sag - i, kiv + c), (sag - i, n - i), (sol + i, n - i)), fill=255)
        im.paste(Image.alpha_composite(im, kat), (0, 0), maske)
        d = ImageDraw.Draw(im)
    if n >= 32:
        satirlar_ciz(d, n, sol + ken, ken, sag - kiv, eust)

    # Kıvrık köşe
    d.polygon(P((sag - kiv, 0), (sag, kiv), (sag - kiv, kiv)), fill=MUREKKEP)
    if kiv - 2 * i > 0:
        d.polygon(P((sag - kiv + i, i * 2.42), (sag - i * 2.42, kiv - i), (sag - kiv + i, kiv - i)), fill=KIVRIM)

    d.rounded_rectangle((0, eust * K, n * K - 1, ealt * K - 1), {16: 1, 20: 1, 24: 1}.get(n, n * 0.05) * K, fill=ETIKET)
    if n in MINIK:
        satirlar = [h.split() for h in MINIK[n]]
        gen = sum(len(h[0]) for h in satirlar) + 2
        x, y = (n - gen) // 2, eust + (ealt - eust - len(satirlar[0])) // 2
        for h in satirlar:
            for j, satir in enumerate(h):
                for k, dolu in enumerate(satir):
                    if dolu == "1":
                        d.rectangle(((x + k) * K, (y + j) * K, (x + k + 1) * K - 1, (y + j + 1) * K - 1), fill=HARF)
            x += len(h[0]) + 1
        return im.resize((n, n), Image.BOX)
    x, y = (n - 3 * en - 2 * ara) // 2, eust + (ealt - eust - boy) // 2
    for t in "PDF":
        harf(d, t, x, y, en, boy, dik, yat)
        x += en + ara
    return im.resize((n, n), Image.BOX)


def ico(resimler, yol):
    veri = []
    for im in resimler:
        b = io.BytesIO()
        im.save(b, "PNG")
        veri.append((im.width, b.getvalue()))
    kay, bas, govde = 6 + 16 * len(veri), b"", b""
    for n, v in veri:
        bas += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(v), kay + len(govde))
        govde += v
    yol.write_bytes(struct.pack("<HHH", 0, 1, len(veri)) + bas + govde)


hepsi = [ciz(n) for n in OLCU]
for im in hepsi:
    im.save(CIKTI / f"{im.width}.png")
ico(hepsi, KOK / "src-tauri/icons/belge.ico")

# Kontrol levhası: gerçek boy ve büyütülmüş, açık ve koyu zeminde; yanında uygulama simgesi
L = Image.new("RGB", (1500, 900), (255, 255, 255))
D = ImageDraw.Draw(L)
D.rectangle((0, 450, 1500, 900), fill=(32, 32, 32))
for z in (0, 450):
    x = 20
    for im in hepsi[:-1]:
        L.paste(im, (x, z + 20), im)
        x += im.width + 18
    L.paste(hepsi[-1], (1220, z + 20), hepsi[-1])
    x = 20
    for im, k in zip(hepsi[:5], (12, 10, 8, 6, 5)):
        b = im.resize((im.width * k, im.height * k), Image.NEAREST)
        L.paste(b, (x, z + 190), b)
        x += b.width + 24
L.save(CIKTI / "levha.png")
