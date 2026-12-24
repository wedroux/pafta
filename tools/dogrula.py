"""Kaydedilen dosyaları bağımsız bir okuyucuyla (MuPDF) denetler."""
import sys, pymupdf
from pathlib import Path
sys.stdout.reconfigure(encoding="utf8")
O = Path(__file__).parent.parent / "test" / "out"
d = pymupdf.open(O / "Çalışma ğüş.pdf")
for a in d[0].annots(): print("işaret:", a.type[1], [round(v) for v in a.rect], "| metin:", d[0].get_textbox(a.rect).strip()[:60].replace("\n", " / ") if a.type[0] in (8, 9) else "")
print("onarım gerekti mi:", d.is_repaired, "| sayfa:", len(d)); d[0].get_pixmap(dpi=90).save(O / "mupdf-isaret.png")
f = pymupdf.open(O / "form-dolu.pdf")
for w in f[0].widgets(): print("form:", w.field_name, repr(w.field_value))
f[0].get_pixmap(dpi=90).save(O / "mupdf-form.png")
