"""PDF output with correct Arabic: shaping (arabic-reshaper) + bidi, RTL tables, IBM Plex Sans Arabic.

The look follows the Excel reports: a blue title band, a framed subtitle line, gray column
headings, light-blue alternate rows and a thick outer frame.

Arabic is wrapped *before* it is reordered for display: every line is measured in logical
order, then shaped and reversed on its own, so a cell that takes two lines reads top to bottom.
"""
from __future__ import annotations

import re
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

# the report palette (same as the Excel exports)
BLUE = colors.HexColor("#29559C")
HEAD = colors.HexColor("#D3D3D3")
BAND = colors.HexColor("#F0F8FF")
INK = colors.HexColor("#111111")
MUTED = colors.HexColor("#555555")
RULE = colors.HexColor("#8C8C8C")
FRAME = colors.black

PAD = 5  # horizontal cell padding (points)
MARGIN = 13 * mm


def _fonts() -> None:
    global _registered
    if _registered:
        return
    pdfmetrics.registerFont(TTFont("Plex", str(FONT_DIR / "IBMPlexSansArabic-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("Plex-Bold", str(FONT_DIR / "IBMPlexSansArabic-Bold.ttf")))
    _registered = True


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _is_ar(s: str) -> bool:
    return any("؀" <= ch <= "ۿ" for ch in s)


def _clean(text: Any) -> str:
    """One space between words; line breaks are kept."""
    if text is None:
        return ""
    return "\n".join(" ".join(line.split()) for line in str(text).split("\n")).strip()


_LTR_RUN = re.compile(r"[A-Za-z0-9][A-Za-z0-9\-/:.,_@#%+]*[A-Za-z0-9%]|[A-Za-z0-9]")


def _visual(line: str) -> str:
    """Shape and reorder one line. Numbers, dates and Latin words are held as single tokens so the
    bidi pass cannot flip their parts (e.g. a date at the end of an Arabic sentence)."""
    import arabic_reshaper
    from bidi.algorithm import get_display
    runs: list[str] = []

    def hold(m: re.Match) -> str:
        runs.append(m.group(0))
        return chr(0xE000 + len(runs) - 1)

    held = _LTR_RUN.sub(hold, line)
    out = get_display(arabic_reshaper.reshape(held))
    return "".join(runs[ord(ch) - 0xE000] if 0xE000 <= ord(ch) < 0xE000 + len(runs) else ch for ch in out)


def width_of(text: str, font: str = "Plex", size: float = 8.5) -> float:
    _fonts()
    if _is_ar(text):
        import arabic_reshaper
        text = arabic_reshaper.reshape(text)
    return pdfmetrics.stringWidth(text, font, size)


def _wrap(text: str, width: float | None, font: str, size: float) -> list[str]:
    """Split logical text into lines that fit ``width`` (words are never cut unless longer than a line)."""
    out: list[str] = []
    for para in str(text).split("\n"):
        words = para.split()
        if not words:
            out.append("")
            continue
        if width is None:
            out.append(" ".join(words))
            continue
        line = ""
        for w in words:
            cand = f"{line} {w}" if line else w
            if line and width_of(cand, font, size) > width:
                out.append(line)
                line = w
            else:
                line = cand
        out.append(line)
    return out


def shape(text: Any, width: float | None = None, font: str = "Plex", size: float = 8.5) -> str:
    """Paragraph markup for ``text``: Arabic lines wrapped in logical order, then shaped and reordered one by one."""
    s = _clean(text)
    if not _is_ar(s):
        return _esc(s).replace("\n", "<br/>")
    return "<br/>".join(_esc(_visual(line)) for line in _wrap(s, width, font, size))


def styles(lang: str):
    _fonts()
    al = TA_RIGHT if lang == "ar" else TA_LEFT
    return {
        "title": ParagraphStyle("t", fontName="Plex-Bold", fontSize=17, leading=24, alignment=al, textColor=colors.white),
        "sub": ParagraphStyle("s", fontName="Plex", fontSize=9, leading=13, alignment=al, textColor=INK),
        "info": ParagraphStyle("i", fontName="Plex", fontSize=9, leading=13, alignment=al, textColor=MUTED),
        "h": ParagraphStyle("h", fontName="Plex-Bold", fontSize=11.5, leading=17, alignment=al, textColor=BLUE, spaceBefore=6),
        "cell": ParagraphStyle("c", fontName="Plex", fontSize=8.5, leading=12.5, alignment=al, textColor=INK),
        "head": ParagraphStyle("hd", fontName="Plex-Bold", fontSize=8.5, leading=12, alignment=TA_CENTER, textColor=INK),
        "num": ParagraphStyle("n", fontName="Plex", fontSize=8.5, leading=12.5, alignment=TA_CENTER, textColor=INK),
        "body": ParagraphStyle("b", fontName="Plex", fontSize=10.5, leading=18, alignment=al, textColor=INK),
    }


def _fit_widths(natural: list[float], minimum: list[float], avail: float) -> list[float]:
    """Column widths: the natural widths, stretched to the page or, when too wide, the widest columns narrowed first."""
    total = sum(natural)
    if total <= avail:
        extra = avail - total
        return [w + extra * w / total for w in natural] if total else [avail / max(1, len(natural))] * len(natural)
    lo, hi = 0.0, max(natural)
    for _ in range(40):  # find the cap where the capped widths just fit
        cap = (lo + hi) / 2
        if sum(max(m, min(w, cap)) for w, m in zip(natural, minimum)) > avail:
            hi = cap
        else:
            lo = cap
    widths = [max(m, min(w, lo)) for w, m in zip(natural, minimum)]
    over = sum(widths) - avail
    if over > 0.5:  # even the longest words do not fit: shrink everything evenly
        widths = [w * avail / sum(widths) for w in widths]
    return widths


def table(rows: list[list[Any]], header: list[str] | None, lang: str, widths: list[float] | None = None, numeric: set[int] | None = None,
          avail: float | None = None, totals: bool = False):
    """A framed report table. ``totals``: the last row is a total row (gray, ruled)."""
    st = styles(lang)
    numeric = numeric or set()
    has_head = bool(header) and any(str(h or "").strip() for h in header)
    ncol = len(header) if header else (len(rows[0]) if rows else 1)
    avail = avail or (A4[0] - 2 * MARGIN)
    if widths is None:
        natural, minimum = [], []
        for i in range(ncol):
            cells = [str(r[i]) if i < len(r) and r[i] is not None else "" for r in rows[:400]]
            hw = width_of(str(header[i] or ""), "Plex-Bold") if has_head else 0
            longest = max([width_of(c) for c in cells] + [hw * 0.6, 14])
            word = max([width_of(w) for c in cells for w in c.split()] + [width_of(w, "Plex-Bold") for w in str(header[i] or "").split()] + [10]) if has_head else \
                max([width_of(w) for c in cells for w in c.split()] + [10])
            natural.append(min(longest, 260) + 2 * PAD + 2)
            minimum.append(min(word, 120) + 2 * PAD + 2)
        widths = _fit_widths(natural, minimum, avail)

    def cell(v, i, head=False):
        inner = widths[i] - 2 * PAD - 1
        if head:
            return Paragraph(shape(v, inner, "Plex-Bold"), st["head"])
        return Paragraph(shape(v, inner), st["num"] if i in numeric else st["cell"])

    data = [[cell(h, i, True) for i, h in enumerate(header)]] if has_head else []
    data += [[cell(v, i) for i, v in enumerate(r)] for r in rows]
    if not data:
        data = [[""] * ncol]
    w = list(widths)
    if lang == "ar":
        data = [list(reversed(r)) for r in data]
        w = list(reversed(w))
    t = Table(data, colWidths=w, repeatRows=1 if has_head else 0)
    first = 1 if has_head else 0
    cmds = [
        ("BOX", (0, 0), (-1, -1), 1.4, FRAME),
        ("LINEBEFORE", (1, 0), (-1, -1), 0.4, RULE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), PAD), ("RIGHTPADDING", (0, 0), (-1, -1), PAD),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
    ]
    if has_head:
        cmds += [("BACKGROUND", (0, 0), (-1, 0), HEAD), ("LINEBELOW", (0, 0), (-1, 0), 1.2, FRAME),
                 ("TOPPADDING", (0, 0), (-1, 0), 5), ("BOTTOMPADDING", (0, 0), (-1, 0), 6)]
    body_end = -2 if totals and len(data) > first + 1 else -1
    cmds.append(("ROWBACKGROUNDS", (0, first), (-1, body_end), [BAND, colors.white]))
    if totals and len(data) > first + 1:
        cmds += [("BACKGROUND", (0, -1), (-1, -1), HEAD), ("LINEABOVE", (0, -1), (-1, -1), 1, FRAME)]
    t.setStyle(TableStyle(cmds))
    return t


def kv_table(pairs: list[tuple[str, Any]], lang: str, avail: float | None = None, cols: int = 2):
    """Label/value pairs in ``cols`` columns (labels gray, values white), framed like the reports."""
    st = styles(lang)
    avail = avail or (A4[0] - 2 * MARGIN)
    per = (len(pairs) + cols - 1) // cols
    lw = max([width_of(str(k), "Plex-Bold") for k, _ in pairs] + [40]) + 2 * PAD + 2
    lw = min(lw, avail / cols * 0.45)
    vw = avail / cols - lw
    widths = [lw, vw] * cols
    rows = []
    for r in range(per):
        line = []
        for c in range(cols):
            i = c * per + r
            k, v = pairs[i] if i < len(pairs) else ("", "")
            line += [Paragraph(shape(k, lw - 2 * PAD - 1, "Plex-Bold"), st["head"].clone("kv", alignment=st["cell"].alignment)),
                     Paragraph(shape(v, vw - 2 * PAD - 1), st["cell"])]
        rows.append(line)
    if lang == "ar":
        rows = [list(reversed(r)) for r in rows]
        widths = list(reversed(widths))
    t = Table(rows, colWidths=widths)
    label_cols = [i for i in range(2 * cols) if (i % 2 == 0) != (lang == "ar")]
    cmds = [("BOX", (0, 0), (-1, -1), 1.4, FRAME), ("INNERGRID", (0, 0), (-1, -1), 0.4, RULE), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), PAD), ("RIGHTPADDING", (0, 0), (-1, -1), PAD),
            ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5)]
    cmds += [("BACKGROUND", (c, 0), (c, -1), HEAD) for c in label_cols]
    t.setStyle(TableStyle(cmds))
    return t


def _banner(title: str, subtitle: str, org: str, lang: str, avail: float):
    st = styles(lang)
    day = datetime.now().strftime("%Y-%m-%d")
    made = f"أُنشئ بواسطة UniStaff بتاريخ {day}" if lang == "ar" else f"Created with UniStaff on {day}"
    line2 = "  ·  ".join(x for x in (org, made) if x)
    inner = avail - 2 * 14
    rows = [[Paragraph(shape(title, inner, "Plex-Bold", 17), st["title"])], [Paragraph(shape(line2, inner, "Plex", 9), st["sub"])]]
    if subtitle:
        rows.append([Paragraph(shape(subtitle, inner, "Plex", 9), st["info"])])
    t = Table(rows, colWidths=[avail])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, 0), BLUE), ("BOX", (0, 0), (-1, -1), 1.4, FRAME),
        ("LINEBELOW", (0, 0), (0, 0), 1.0, FRAME),
        ("LEFTPADDING", (0, 0), (-1, -1), 14), ("RIGHTPADDING", (0, 0), (-1, -1), 14),
        ("TOPPADDING", (0, 0), (0, 0), 11), ("BOTTOMPADDING", (0, 0), (0, 0), 13),
        ("TOPPADDING", (0, 1), (-1, -1), 4), ("BOTTOMPADDING", (0, 1), (-1, -1), 5),
    ]))
    return t


def build(path: Path | str, title: str, subtitle: str, blocks: list, lang: str = "ar", wide: bool = False, org: str = "") -> None:
    st = styles(lang)
    size = landscape(A4) if wide else A4
    avail = size[0] - 2 * MARGIN

    def footer(c, doc):
        c.saveState()
        c.setStrokeColor(BLUE)
        c.setLineWidth(1.2)
        c.line(MARGIN, 13 * mm, size[0] - MARGIN, 13 * mm)
        c.setFont("Plex", 7.5)
        c.setFillColor(MUTED)
        c.drawCentredString(size[0] / 2, 8.5 * mm, f"UniStaff  ·  {datetime.now().strftime('%Y-%m-%d %H:%M')}  ·  {doc.page}")
        c.restoreState()

    doc = SimpleDocTemplate(str(path), pagesize=size, rightMargin=MARGIN, leftMargin=MARGIN, topMargin=MARGIN, bottomMargin=18 * mm,
                            title=title, author="UniStaff")
    story: list = [_banner(title, subtitle, org, lang, avail), Spacer(1, 6 * mm)]
    for b in blocks:
        if isinstance(b, str):
            story.append(Paragraph(shape(b, avail, "Plex-Bold", 11.5), st["h"]))
        elif isinstance(b, tuple) and b[0] == "p":
            story.append(Paragraph(shape(b[1], avail, "Plex", 10.5), st["body"]))
        else:
            story.append(b)
        story.append(Spacer(1, 3 * mm))
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
