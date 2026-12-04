"""PDF output with correct Arabic: shaping (arabic-reshaper) + bidi, RTL tables, IBM Plex Sans Arabic."""
from __future__ import annotations

from datetime import datetime
from pathlib import Path
from typing import Any

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FONT_DIR = Path(__file__).resolve().parent / "assets" / "fonts"
_registered = False

INK = colors.HexColor("#171b22")
MUTED = colors.HexColor("#5d6573")
BORDER = colors.HexColor("#dfe2e7")
FILL = colors.HexColor("#f4f5f7")
ACCENT = colors.HexColor("#2e7d57")
ACCENT_SOFT = colors.HexColor("#e3f1e9")


def _fonts() -> None:
    global _registered
    if _registered:
        return
    pdfmetrics.registerFont(TTFont("Plex", str(FONT_DIR / "IBMPlexSansArabic-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("Plex-Bold", str(FONT_DIR / "IBMPlexSansArabic-Bold.ttf")))
    _registered = True


def shape(text: Any) -> str:
    """Shape Arabic letters and reorder for display; Latin-only text passes through."""
    s = "" if text is None else str(text)
    if not any("؀" <= ch <= "ۿ" for ch in s):
        return _esc(s)
    import arabic_reshaper
    from bidi.algorithm import get_display
    return _esc(get_display(arabic_reshaper.reshape(s)))


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def styles(lang: str):
    _fonts()
    al = TA_RIGHT if lang == "ar" else TA_LEFT
    return {
        "title": ParagraphStyle("t", fontName="Plex-Bold", fontSize=15, leading=21, alignment=al, textColor=INK),
        "sub": ParagraphStyle("s", fontName="Plex", fontSize=9.5, leading=14, alignment=al, textColor=MUTED),
        "h": ParagraphStyle("h", fontName="Plex-Bold", fontSize=11.5, leading=17, alignment=al, textColor=ACCENT, spaceBefore=8),
        "cell": ParagraphStyle("c", fontName="Plex", fontSize=8.5, leading=12, alignment=al, textColor=INK),
        "head": ParagraphStyle("hd", fontName="Plex-Bold", fontSize=8.5, leading=12, alignment=al, textColor=INK),
        "num": ParagraphStyle("n", fontName="Plex", fontSize=8.5, leading=12, alignment=TA_CENTER, textColor=INK),
        "body": ParagraphStyle("b", fontName="Plex", fontSize=10.5, leading=18, alignment=al, textColor=INK),
    }


def table(rows: list[list[Any]], header: list[str], lang: str, widths: list[float] | None = None, numeric: set[int] | None = None):
    st = styles(lang)
    numeric = numeric or set()

    def cell(v, i, head=False):
        if head:
            return Paragraph(shape(v), st["head"])
        return Paragraph(shape(v), st["num"] if i in numeric else st["cell"])

    data = [[cell(h, i, True) for i, h in enumerate(header)]]
    data += [[cell(v, i) for i, v in enumerate(r)] for r in rows]
    if lang == "ar":
        data = [list(reversed(r)) for r in data]
        widths = list(reversed(widths)) if widths else None
    t = Table(data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), ACCENT_SOFT),
        ("LINEBELOW", (0, 0), (-1, 0), 0.8, ACCENT),
        ("GRID", (0, 1), (-1, -1), 0.4, BORDER),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, FILL]),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return t


def build(path: Path | str, title: str, subtitle: str, blocks: list, lang: str = "ar", wide: bool = False, org: str = "") -> None:
    st = styles(lang)
    size = landscape(A4) if wide else A4

    def footer(c, doc):
        c.saveState()
        c.setFont("Plex", 7.5)
        c.setFillColor(MUTED)
        text = f"UniStaff · {datetime.now().strftime('%Y-%m-%d %H:%M')} · {doc.page}"
        c.drawCentredString(size[0] / 2, 9 * mm, text)
        c.setStrokeColor(ACCENT)
        c.setLineWidth(1.2)
        c.line(15 * mm, size[1] - 12 * mm, size[0] - 15 * mm, size[1] - 12 * mm)
        c.restoreState()

    doc = SimpleDocTemplate(str(path), pagesize=size, rightMargin=14 * mm, leftMargin=14 * mm, topMargin=17 * mm, bottomMargin=16 * mm,
                            title=title, author="UniStaff")
    story = []
    if org:
        story.append(Paragraph(shape(org), st["sub"]))
    story += [Paragraph(shape(title), st["title"]), Paragraph(shape(subtitle), st["sub"]), Spacer(1, 5 * mm)]
    for b in blocks:
        if isinstance(b, str):
            story.append(Paragraph(shape(b), st["h"]))
        elif isinstance(b, tuple) and b[0] == "p":
            story.append(Paragraph(shape(b[1]), st["body"]))
        else:
            story.append(b)
        story.append(Spacer(1, 3 * mm))
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
