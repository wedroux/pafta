"""Pafta PDF'in logosu: tek bir çizgi demeti bükülerek P olur, zemin köşesi kıvrık bir sayfadır. Düz zeminli hâli Pafta markasınındır.
Her boyda tel sayısı ve kalınlığı ayrıdır.
python tools/uygulama_simge.py  ->  icon.png, src-tauri/icons/* ve test/out/logo/{levha,pafta-marka}.png"""
import io, struct
from pathlib import Path
import numpy as np
from PIL import Image, ImageColor, ImageDraw

KOK = Path(__file__).resolve().parent.parent
MURDUM, KENAR, ZEYTIN, BUZ, LAVANTA = "#290C29", "#684962", "#999F56", "#BDEBFF", "#D7BCFF"
# boy: (tel sayısı, tel kalınlığı, kenar kalınlığı, dış boşluk) piksel
AYAR = {16: (3, 1.55, 0.7, 0), 20: (3, 1.8, 0.8, 0), 24: (4, 1.6, 0.8, 0), 32: (5, 1.55, 0.9, 1), 40: (6, 1.6, 1, 1), 48: (7, 1.65, 1, 1),
        64: (8, 1.75, 1, 2), 96: (10, 2.0, 1.2, 3), 128: (12, 2.0, 1.4, 4), 256: (15, 2.7, 1.8, 8), 512: (16, 4.9, 3, 16), 1024: (17, 9, 6, 32)}
N = 900
KIVRIM, UC, HARF, KAY = 0.27, ZEYTIN, 0.66, (-0.025, 0.045)  # kıvrımın payı, ucun rengi, harfin payı ve kayması


def egri():
    """Gövde aşağıdan yukarı, sonra karın; demetin kesiti yol boyunca döner."""
    s = np.linspace(0, 1, N)
    x, y = np.zeros(N), np.zeros(N)
    g = s < 0.42
    y[g] = 1.56 * (1 - s[g] / 0.42)
    th = -np.pi / 2 - 0.5 + (s[~g] - 0.42) / 0.58 * (np.pi + 0.85)
    x[~g], y[~g] = 0.36 + 0.86 * np.cos(th), 0.45 + 0.45 * np.sin(th)
    k = np.hanning(121) / np.hanning(121).sum()
    x, y = (np.convolve(np.pad(a, 60, "edge"), k, "valid") for a in (x, y))
    yol = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
    return s, np.interp(s, yol / yol[-1], x), np.interp(s, yol / yol[-1], y), -0.45 + 1.55 * s


def renk(v):
    return tuple(round(float(np.interp(v, [0, 0.5, 1], z))) for z in zip(*map(ImageColor.getrgb, (ZEYTIN, BUZ, LAVANTA))))


def zemin(d, k, boy, bosluk, kenar, kivrik):
    """Yuvarlak köşeli kare; `kivrik` ise sağ üst köşe sayfa gibi öne katlanır."""
    a, b, r, e = bosluk * k, (boy - bosluk) * k - 1, (boy - 2 * bosluk) * 0.225 * k, max(1, round(kenar * k))
    if not kivrik:
        d.rounded_rectangle((a, a, b, b), round(r), MURDUM, KENAR, e)
        return
    f = (b - a) * KIVRIM

    def govde(p, renk):
        q = r - p
        yay = lambda x, y, u: [(x + q * np.cos(np.radians(w)), y + q * np.sin(np.radians(w))) for w in np.linspace(u, u + 90, 40)]
        c = p * 0.414  # kenar, eğik kesimde de aynı kalınlıkta kalır
        d.polygon([(b - f - c, a + p), (b - p, a + f + c)] + yay(b - r, b - r, 0) + yay(a + r, b - r, 90) + yay(a + r, a + r, 180), renk)

    govde(0, KENAR)
    govde(e, MURDUM)
    # Katlanan uç: iç köşesi yumuşak üçgen.
    q = f * 0.3
    ic = [(b - f + q - q * np.sin(w), a + f - q + q * np.cos(w)) for w in np.linspace(np.pi / 2, 0, 30)]
    d.polygon([(b - f, a)] + ic + [(b, a + f)], UC)


def ciz(boy, kivrik=True):
    n, kalin, kenar, bosluk = AYAR[boy]
    k = max(2, min(16, 4096 // boy))
    B = boy * k
    im = Image.new("RGBA", (B, B))
    d = ImageDraw.Draw(im)
    zemin(d, k, boy, bosluk, kenar, kivrik)
    s, x, y, a = egri()
    teller = [(x + v * 0.3 * np.cos(a), y + v * 0.3 * np.sin(a)) for v in np.linspace(-1, 1, n)]
    X, Y = np.array([t[0] for t in teller]), np.array([t[1] for t in teller])
    olcek = (B - 2 * bosluk * k) * (HARF if kivrik else 0.72) / max(np.ptp(X), np.ptp(Y))
    kx, ky = KAY if kivrik else (0, 0)
    X, Y = (X - (X.min() + X.max()) / 2) * olcek + B * (0.5 + kx), (Y - (Y.min() + Y.max()) / 2) * olcek + B * (0.5 + ky)
    e = kalin * k

    def tel(m):
        for i in range(n):
            c = renk(i / (n - 1))
            nokta = list(zip(X[i][m], Y[i][m]))
            d.line(nokta, c, round(e))
            for px, py in nokta[:: max(1, len(nokta) // 220)] + nokta[-1:]:
                d.ellipse((px - e / 2, py - e / 2, px + e / 2, py + e / 2), c)

    tel(s > 0.3)
    # Karnın ucu gövdenin arkasında kalır.
    g = (s < 0.42) & (y > 0.52)
    d.polygon(list(zip(X[0][g] - e * 1.4, Y[0][g])) + list(zip(X[-1][g] + e * 1.4, Y[-1][g]))[::-1], MURDUM)
    tel(s < 0.34)
    return im.resize((boy, boy), Image.LANCZOS)


def ico(resimler, yol):
    veri = []
    for im in resimler:
        b = io.BytesIO()
        im.save(b, "PNG")
        veri.append((im.width, b.getvalue()))
    bas, govde = b"", b""
    for n, v in veri:
        bas += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(v), 6 + 16 * len(veri) + len(govde))
        govde += v
    yol.write_bytes(struct.pack("<HHH", 0, 1, len(veri)) + bas + govde)


if __name__ == "__main__":
    hepsi = {n: ciz(n) for n in AYAR}
    S = KOK / "src-tauri/icons"
    hepsi[1024].save(KOK / "icon.png")
    for ad, n in (("32x32", 32), ("64x64", 64), ("128x128", 128), ("128x128@2x", 256), ("icon", 512)):
        hepsi[n].save(S / f"{ad}.png")
    ico([hepsi[n] for n in AYAR if n <= 256], S / "icon.ico")
    hepsi[1024].save(S / "icon.icns", append_images=[hepsi[n] for n in (32, 64, 128, 256, 512)])
    # Kontrol levhası: gerçek boy ve büyütülmüş, açık ve koyu zeminde
    C = KOK / "test/out/logo"
    C.mkdir(parents=True, exist_ok=True)
    L = Image.new("RGB", (1500, 940), "#e9eef2")
    ImageDraw.Draw(L).rectangle((0, 470, 1500, 940), "#1c1c1c")
    for z in (0, 470):
        x = 20
        for n in (16, 20, 24, 32, 40, 48, 64, 96, 128, 256):
            L.paste(hepsi[n], (x, z + 14), hepsi[n])
            x += n + 18
        x = 20
        for n, kat in ((16, 12), (20, 10), (24, 9), (32, 7)):
            b = hepsi[n].resize((n * kat, n * kat), Image.NEAREST)
            L.paste(b, (x, z + 236), b)
            x += b.width + 22
        L.paste(hepsi[256], (1230, z + 170), hepsi[256])
    L.save(C / "levha.png")
    ciz(1024, False).save(C / "pafta-marka.png")
