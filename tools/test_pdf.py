"""Zor test PDF'leri: büyük kitap, tarama, tablet çizimi, form. Kişisel veri içermez."""
import io, sys, time
from pathlib import Path
import numpy as np, pymupdf
from PIL import Image, ImageFilter
OUT = Path(__file__).parent.parent / "test" / "pdf"; OUT.mkdir(parents=True, exist_ok=True)
FONT = r"C:\Windows\Fonts\cambria.ttc"; ARIAL = r"C:\Windows\Fonts\arial.ttf"
P = ("Akma gerilmesi, malzemenin kalıcı şekil değiştirmeye başladığı gerilmedir. Çekme deneyinde "
     "numune kesit alanı ile uygulanan kuvvetin oranı mühendislik gerilmesini verir. Elastik bölgede "
     "gerilme ile birim uzama doğrusal ilişkilidir ve eğim elastisite modülünü gösterir. ")
rng = np.random.default_rng(1)

def buyuk(n=820):
    d = pymupdf.open(); toc = []
    imgs = []
    for i in range(24):  # farklı foto benzeri görseller; sayfa başına ~140 KB
        a = rng.integers(0, 255, (60, 90, 3), np.uint8)
        im = Image.fromarray(a).resize((900, 600), Image.BICUBIC)
        b = np.asarray(im).astype(int) + rng.integers(-14, 14, (600, 900, 3))
        imgs.append(Image.fromarray(b.clip(0, 255).astype(np.uint8)))
    for i in range(n):
        p = d.new_page(width=595, height=842)
        p.insert_font("tr", ARIAL)
        ch = i // 40 + 1
        if i % 40 == 0: toc.append([1, f"Bölüm {ch}: Malzeme davranışı", i + 1])
        if i % 10 == 0: toc.append([2, f"{ch}.{i % 40 // 10 + 1} Gerilme ve uzama", i + 1])
        p.insert_textbox((60, 50, 535, 90), f"Bölüm {ch} · Sayfa {i+1}", fontname="tr", fontsize=18)
        p.insert_textbox((60, 100, 535, 420), P * 5 + f" ARANAN{i+1:04d}", fontname="tr", fontsize=11)
        im = imgs[i % 24].copy(); im.putpixel((i % 900, i // 900), (0, 0, 0)); im = im.rotate(i % 4 * 90, expand=False)
        s = io.BytesIO(); im.save(s, "JPEG", quality=88 + i % 5)
        p.insert_image((60, 440, 535, 757), stream=s.getvalue())
        s = p.new_shape()
        for k in range(150): s.draw_line((60 + k * 3, 775), (60 + k * 3, 775 + (k * 7 % 30)))
        s.finish(width=.4); s.commit()
    d.set_toc(toc); d.save(OUT / "buyuk-kitap.pdf"); d.close()

def tarama(n=8):
    src = pymupdf.open()
    for i in range(n):
        p = src.new_page(); p.insert_font("tr", FONT)
        p.insert_textbox((60, 60, 535, 780), f"Ders notu {i+1}\n\n" + (P + "\n\n") * 6, fontname="tr", fontsize=13)
    d = pymupdf.open()
    for i, p in enumerate(src):
        x = p.get_pixmap(dpi=200, colorspace="gray"); im = Image.frombytes("L", (x.width, x.height), x.samples)
        im = im.rotate((i % 3 - 1) * .8, fillcolor=250, resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(.7))
        a = np.asarray(im).astype(int) * .86 + 18 + rng.normal(0, 6, (x.height, x.width))
        s = io.BytesIO(); Image.fromarray(a.clip(0, 255).astype(np.uint8)).save(s, "JPEG", quality=70)
        q = d.new_page(width=595, height=842); q.insert_image(q.rect, stream=s.getvalue())
    d.save(OUT / "tarama.pdf")

def tablet():
    d = pymupdf.open()
    for i in range(3):
        p = d.new_page(); p.insert_font("tr", ARIAL)
        p.insert_textbox((60, 60, 535, 400), P * 4, fontname="tr", fontsize=12)
        t = np.linspace(0, 6 * np.pi, 160)
        an = p.add_ink_annot([[(80 + 20 * k, 480 + 40 * np.sin(k)) for k in t]])
        an.set_colors(stroke=(.1, .2, .8)); an.set_border(width=2.2); an.update()
        an = p.add_highlight_annot(pymupdf.Rect(60, 62, 300, 78)); an.set_info(content="Tabletten gelen not"); an.update()
        s = p.new_shape(); s.draw_polyline([(80 + 20 * k, 620 + 30 * np.cos(k * 1.3)) for k in t]); s.finish(color=(.8, .1, .1), width=2); s.commit()
    d.save(OUT / "tablet.pdf")

def form():
    d = pymupdf.open(); p = d.new_page(); p.insert_font("tr", ARIAL)
    p.insert_text((60, 70), "Örnek başvuru formu", fontname="tr", fontsize=18)
    for i, l in enumerate(["Ad Soyad", "Bölüm", "Tarih"]):
        y = 120 + 45 * i; p.insert_text((60, y + 14), l, fontname="tr", fontsize=11)
        w = pymupdf.Widget(); w.field_name = f"alan{i}"; w.field_type = pymupdf.PDF_WIDGET_TYPE_TEXT; w.rect = pymupdf.Rect(160, y, 460, y + 22); w.border_color = (.6,) * 3; w.border_width = 1; w.text_fontsize = 11; p.add_widget(w)
    w = pymupdf.Widget(); w.field_name = "onay"; w.field_type = pymupdf.PDF_WIDGET_TYPE_CHECKBOX; w.rect = pymupdf.Rect(160, 260, 176, 276); w.border_color = (.4,) * 3; w.border_width = 1; w.field_value = False; p.add_widget(w)
    p.insert_text((185, 272), "Okudum, onaylıyorum", fontname="tr", fontsize=11)
    p.insert_text((60, 360), "İmza:", fontname="tr", fontsize=11); p.draw_line((110, 362), (320, 362))
    d.save(OUT / "form.pdf")

def cizim():
    """Boyları bilinen teknik resim: 100 mm çizgi ve 50 x 40 mm dikdörtgen; Word'ün bıraktığı gibi iki yerde yazar adı."""
    mm = 72 / 25.4; d = pymupdf.open()
    for i in range(2):
        p = d.new_page(); p.insert_font("tr", ARIAL); p.insert_text((60, 70), f"Mil yatağı, pafta {i + 1}", fontname="tr", fontsize=14)
        p.draw_line((100, 200), (100 + 100 * mm, 200)); p.draw_rect(pymupdf.Rect(100, 300, 100 + 50 * mm, 300 + 40 * mm))
        p.insert_textbox((60, 500, 535, 700), "Tensile stress is the applied force divided by the cross-sectional area. The yield point marks the end of elastic behaviour.", fontname="tr", fontsize=12)
    d.set_metadata({"title": "Eski başlık", "author": "Eski Yazar", "creator": "Örnek Program", "producer": "Örnek Üretici", "creationDate": "D:20240312101500+03'00'"})
    d.set_xml_metadata('<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>XMP Yazar</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>')
    d.save(OUT / "cizim.pdf")

def yazilar():
    """Yazı düzeltme için farklı programların yazış biçimleri: her sayfa başka bir kodlama."""
    import warnings, matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    from reportlab.pdfgen import canvas; from reportlab.pdfbase import pdfmetrics; from reportlab.pdfbase.ttfonts import TTFont
    d = pymupdf.open()
    def ekle(veri): d.insert_pdf(pymupdf.open("pdf", veri))
    # 1: reportlab. Gömülmeyen Helvetica ve Times, alt kümeli Arial (tek bayt), iki yana yaslı satır, sağa dayalı sayılar, tablo çizgisi
    s = io.BytesIO(); c = canvas.Canvas(s, pagesize=(595, 842)); pdfmetrics.registerFont(TTFont("Ar", ARIAL))
    c.setFont("Helvetica-Bold", 18); c.drawCentredString(297.5, 780, "Deney Raporu")
    c.setFont("Helvetica", 12); c.drawString(60, 740, "Date: 12.03.2024 Friday")
    c.setFont("Times-Roman", 12); c.drawString(60, 715, "The yield point is 250 MPa here.")
    c.setFont("Ar", 12); c.drawString(60, 690, "Akma gerilmesi 250 MPa olarak ölçüldü.")
    t = c.beginText(60, 665); t.setFont("Ar", 12); t.setWordSpace(4); t.textOut("Bu satır iki yana yaslıdır "); t.setFont("Helvetica-Bold", 12); t.textOut("ve kalin"); t.setFont("Ar", 12); t.textOut(" biter."); t.setWordSpace(0); c.drawText(t)
    for i, x in enumerate(["12,50", "1.250,00", "7,25"]): c.setFont("Ar", 11); c.drawString(60, 620 - i * 18, f"Kalem {i + 1}"); c.drawRightString(300, 620 - i * 18, x)
    c.line(102, 632, 102, 580); c.drawString(103, 620, "Not")
    c.saveState(); c.translate(500, 300); c.rotate(90); c.setFont("Ar", 12); c.drawString(0, 0, "Dik yazı burada"); c.restoreState()
    c.setFillColorRGB(.9, .95, 1); c.rect(55, 500, 300, 24, fill=1, stroke=0); c.setFillColorRGB(.7, .1, .1); c.setFont("Ar", 13); c.drawString(62, 507, "Renkli zeminde kırmızı yazı")
    c.beginForm("ust"); c.setFont("Ar", 10); c.drawString(60, 810, "Ortak üst yazı"); c.endForm(); c.doForm("ust"); c.showPage(); c.doForm("ust"); c.setFont("Ar", 12); c.drawString(60, 700, "Üst yazısı ortak ikinci sayfa"); c.save(); ekle(s.getvalue())
    # 3-4: matplotlib. Type3 ve TrueType
    for tip in (3, 42):
        with plt.rc_context({"pdf.fonttype": tip, "font.family": "DejaVu Sans"}):
            f = plt.figure(figsize=(6, 4)); f.text(.1, .8, "Gerilme uzama grafiği", fontsize=16); f.text(.1, .6, "Maximum stress 420 MPa", fontsize=12); s = io.BytesIO(); f.savefig(s, format="pdf"); plt.close(f); ekle(s.getvalue())
    # 5: çevrilmiş sayfa
    p = d.new_page(); p.insert_font("tr", ARIAL); p.insert_text((60, 700), "Yatay sayfadaki yazı", fontname="tr", fontsize=14, rotate=90); p.set_rotation(90)
    # 6: taranmış gibi görünmez yazı
    p = d.new_page(); p.insert_text((60, 70), "Gorunmez katman", fontsize=14, render_mode=3)
    # 7: LaTeX gibi: sözcük arası boşluk harfi yok, harf araları elle sıkıştırılmış, ToUnicode yok, üs var
    p = d.new_page(); p.insert_text((60, 70), "x", fontsize=1, color=(1, 1, 1)); x = p.get_contents()[-1]
    d.update_stream(x, b"BT /helv 11 Tf 60 700 Td [(The)-333(stress)-333(is)-333(giv)28(en)-333(b)28(y)-333(E)]TJ /helv 7 Tf 119.5 4 Td [(2)]TJ ET BT /helv 11 Tf 60 680 Td (first) Tj ( second) Tj ( third) Tj T* 0 -14 Td (relative \\(next\\) line) Tj ET")
    d.save(OUT / "yazilar.pdf", garbage=1); d.close()

import sys
for f in [g for g in (buyuk, tarama, tablet, form, cizim, yazilar) if not sys.argv[1:] or g.__name__ in sys.argv[1:]]:
    t = time.time(); f(); print(f.__name__, f"{time.time()-t:.1f}s")
for f in sorted(OUT.glob("*.pdf")): print(f.name, f"{f.stat().st_size/1e6:.1f} MB")
