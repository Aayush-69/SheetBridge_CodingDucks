"""
Generate SheetBridge_Final.pptx — a 10-slide widescreen (16:9) hackathon pitch deck
for team Coding Ducks (Open Innovation Wildcard Track · Hyperlearning Winter Hackathon 2026).

Design system: strict obsidian / plum / crimson / burgundy / electric-purple palette.
ZERO green RGB values anywhere (including embedded Office theme XML).
"""

from __future__ import annotations

import os
import zipfile
import shutil
import tempfile
from lxml import etree

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
from pptx.oxml.ns import qn


# ---------------------------------------------------------------------------
# Strict Color Palette (NO GREEN anywhere; G < min(R, B) except #F8F9FA white)
# ---------------------------------------------------------------------------
C_BG          = RGBColor(0x0B, 0x09, 0x0D)  # #0B090D deep obsidian black
C_SURFACE     = RGBColor(0x16, 0x12, 0x1A)  # #16121A dark plum-charcoal card
C_SURFACE_ALT = RGBColor(0x1D, 0x15, 0x23)  # #1D1523 slightly elevated plum surface
C_SURFACE_DIM = RGBColor(0x12, 0x0E, 0x16)  # #120E16 recessed panel (Before card)
C_BORDER      = RGBColor(0x2D, 0x1B, 0x2E)  # #2D1B2E thin card border
C_BORDER_SOFT = RGBColor(0x38, 0x26, 0x3C)  # #38263C subtle divider / hairline
C_CRIMSON     = RGBColor(0xC9, 0x18, 0x4A)  # #C9184A primary accent
C_CRIMSON_HI  = RGBColor(0xFF, 0x4D, 0x79)  # #FF4D79 bright crimson text/rim on dark
C_CRIMSON_BG  = RGBColor(0x2A, 0x0D, 0x18)  # #2A0D18 dark crimson pill/row tint
C_BURGUNDY    = RGBColor(0x59, 0x0D, 0x22)  # #590D22 secondary accent
C_BURG_RIM    = RGBColor(0x7A, 0x19, 0x35)  # #7A1935 muted burgundy rim
C_BURG_BG     = RGBColor(0x21, 0x0E, 0x17)  # #210E17 dark burgundy tint
C_PURPLE      = RGBColor(0x7B, 0x2C, 0xBF)  # #7B2CBF highlight accent
C_PURPLE_HI   = RGBColor(0xB1, 0x78, 0xEC)  # #B178EC high-contrast purple text on dark
C_PURPLE_BG   = RGBColor(0x22, 0x13, 0x33)  # #221333 dark purple pill/row tint
C_PURPLE_RIM  = RGBColor(0x46, 0x21, 0x6B)  # #46216B subtle purple border
C_INK         = RGBColor(0xF8, 0xF9, 0xFA)  # #F8F9FA primary crisp white ink
C_MUTED       = RGBColor(0xB8, 0xB2, 0xC2)  # #B8B2C2 muted silver-lavender ink

FONT_NAME = "Segoe UI"
SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)
MARGIN_X = Inches(0.68)
CONTENT_W = SLIDE_W - 2 * MARGIN_X  # 11.973 in


# ---------------------------------------------------------------------------
# Low-level XML & Shape Helpers
# ---------------------------------------------------------------------------
def set_slide_bg(slide, color: RGBColor = C_BG) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def disable_shadow(shape) -> None:
    spPr = shape._element.spPr
    effectLst = spPr.find(qn("a:effectLst"))
    if effectLst is not None:
        spPr.remove(effectLst)
    spPr.append(etree.Element(qn("a:effectLst")))


def set_fill_alpha(shape, alpha_pct: float) -> None:
    """Set solid fill opacity (0..100%)."""
    spPr = shape._element.spPr
    solid = spPr.find(qn("a:solidFill"))
    if solid is None:
        return
    srgb = solid.find(qn("a:srgbClr"))
    if srgb is None:
        return
    old = srgb.find(qn("a:alpha"))
    if old is not None:
        srgb.remove(old)
    alpha_el = etree.SubElement(srgb, qn("a:alpha"))
    alpha_el.set("val", str(int(round(alpha_pct * 1000))))


def set_line_alpha(shape, alpha_pct: float) -> None:
    spPr = shape._element.spPr
    ln = spPr.find(qn("a:ln"))
    if ln is None:
        return
    solid = ln.find(qn("a:solidFill"))
    if solid is None:
        return
    srgb = solid.find(qn("a:srgbClr"))
    if srgb is None:
        return
    old = srgb.find(qn("a:alpha"))
    if old is not None:
        srgb.remove(old)
    alpha_el = etree.SubElement(srgb, qn("a:alpha"))
    alpha_el.set("val", str(int(round(alpha_pct * 1000))))


def set_dashed_line(shape, dash: str = "dash") -> None:
    spPr = shape._element.spPr
    ln = spPr.find(qn("a:ln"))
    if ln is None:
        ln = etree.SubElement(spPr, qn("a:ln"))
    old = ln.find(qn("a:prstDash"))
    if old is not None:
        ln.remove(old)
    pd = etree.SubElement(ln, qn("a:prstDash"))
    pd.set("val", dash)


def set_run_tracking(run, hundredths_pt: int) -> None:
    """Set character spacing in hundredths of a point (e.g. 140 => +1.4pt)."""
    rPr = run._r.get_or_add_rPr()
    rPr.set("spc", str(hundredths_pt))


def set_corner_radius(shape, radius_ratio: float) -> None:
    """Set rounded rectangle corner radius adjustment (0..0.5)."""
    try:
        shape.adjustments[0] = radius_ratio
    except Exception:
        pass


def set_notes(slide, text: str) -> None:
    notes_slide = slide.notes_slide
    tf = notes_slide.notes_text_frame
    tf.clear()
    p = tf.paragraphs[0]
    p.text = text.strip()


def add_rect(
    slide, x, y, w, h,
    fill=C_SURFACE,
    border=None,
    border_pt: float = 0.85,
    rounded: bool = False,
    radius: float = 0.06,
    alpha: float | None = None,
):
    stype = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    sh = slide.shapes.add_shape(stype, int(x), int(y), int(w), int(h))
    if rounded:
        set_corner_radius(sh, radius)
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
        if alpha is not None:
            set_fill_alpha(sh, alpha)
    if border is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = border
        sh.line.width = Pt(border_pt)
    disable_shadow(sh)
    return sh


def add_oval(
    slide, x, y, w, h,
    fill=None,
    border=None,
    border_pt: float = 1.0,
    fill_alpha: float | None = None,
    line_alpha: float | None = None,
    dashed: bool = False,
):
    sh = slide.shapes.add_shape(MSO_SHAPE.OVAL, int(x), int(y), int(w), int(h))
    if fill is None:
        sh.fill.background()
    else:
        sh.fill.solid()
        sh.fill.fore_color.rgb = fill
        if fill_alpha is not None:
            set_fill_alpha(sh, fill_alpha)
    if border is None:
        sh.line.fill.background()
    else:
        sh.line.color.rgb = border
        sh.line.width = Pt(border_pt)
        if line_alpha is not None:
            set_line_alpha(sh, line_alpha)
        if dashed:
            set_dashed_line(sh, "dash")
    disable_shadow(sh)
    return sh


def add_line(
    slide, x1, y1, x2, y2,
    color=C_BORDER_SOFT,
    width_pt: float = 1.25,
    arrow_end: bool = False,
    arrow_start: bool = False,
    dashed: bool = False,
    alpha: float | None = None,
):
    conn = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, int(x1), int(y1), int(x2), int(y2))
    conn.line.color.rgb = color
    conn.line.width = Pt(width_pt)
    spPr = conn._element.spPr
    ln = spPr.find(qn("a:ln"))
    if arrow_end and ln is not None:
        tail = etree.SubElement(ln, qn("a:tailEnd"))
        tail.set("type", "triangle")
        tail.set("w", "med")
        tail.set("len", "med")
    if arrow_start and ln is not None:
        head = etree.SubElement(ln, qn("a:headEnd"))
        head.set("type", "triangle")
        head.set("w", "med")
        head.set("len", "med")
    if dashed:
        set_dashed_line(conn, "dash")
    if alpha is not None:
        set_line_alpha(conn, alpha)
    disable_shadow(conn)
    return conn


def add_textbox(
    slide, x, y, w, h,
    text: str = "",
    size: float = 14,
    color: RGBColor = C_INK,
    bold: bool = False,
    italic: bool = False,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    tracking: int | None = None,
    line_spacing: float = 1.2,
    font_name: str = FONT_NAME,
):
    tb = slide.shapes.add_textbox(int(x), int(y), int(w), int(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0)
    tf.margin_right = Inches(0)
    tf.margin_top = Inches(0)
    tf.margin_bottom = Inches(0)
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    if text:
        r = p.add_run()
        r.text = text
        r.font.name = font_name
        r.font.size = Pt(size)
        r.font.color.rgb = color
        r.font.bold = bold
        r.font.italic = italic
        if tracking is not None:
            set_run_tracking(r, tracking)
    return tb


def add_rich_textbox(
    slide, x, y, w, h,
    segments: list[tuple[str, float, RGBColor, bool, bool]],
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    line_spacing: float = 1.22,
    space_after_pt: float = 0,
):
    """Add single-paragraph rich textbox. Each segment: (text, size, color, bold, italic)."""
    tb = slide.shapes.add_textbox(int(x), int(y), int(w), int(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.vertical_anchor = valign
    tf.margin_left = Inches(0)
    tf.margin_right = Inches(0)
    tf.margin_top = Inches(0)
    tf.margin_bottom = Inches(0)
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    if space_after_pt:
        p.space_after = Pt(space_after_pt)
    for txt, sz, clr, bld, itl in segments:
        r = p.add_run()
        r.text = txt
        r.font.name = FONT_NAME
        r.font.size = Pt(sz)
        r.font.color.rgb = clr
        r.font.bold = bld
        r.font.italic = itl
    return tb


def add_pill(
    slide, x, y, w, h,
    label: str,
    fill=C_CRIMSON_BG,
    border=C_CRIMSON,
    text_color=C_CRIMSON_HI,
    size: float = 10.5,
    bold: bool = True,
    tracking: int = 80,
    border_pt: float = 0.85,
):
    pill = add_rect(
        slide, x, y, w, h,
        fill=fill, border=border, border_pt=border_pt,
        rounded=True, radius=0.48,
    )
    tf = pill.text_frame
    tf.word_wrap = False
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    tf.margin_left = Inches(0.06)
    tf.margin_right = Inches(0.06)
    tf.margin_top = Inches(0)
    tf.margin_bottom = Inches(0)
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = label
    r.font.name = FONT_NAME
    r.font.size = Pt(size)
    r.font.color.rgb = text_color
    r.font.bold = bold
    set_run_tracking(r, tracking)
    return pill


def add_chevron(slide, x, y, w, h, fill=C_CRIMSON):
    sh = slide.shapes.add_shape(MSO_SHAPE.CHEVRON, int(x), int(y), int(w), int(h))
    sh.fill.solid()
    sh.fill.fore_color.rgb = fill
    sh.line.fill.background()
    disable_shadow(sh)
    return sh


def add_slide_chrome(slide, eyebrow: str, headline: str, slide_num: int, total: int = 10) -> None:
    """Consistent minimal header + footer chrome for content slides (2..9)."""
    set_slide_bg(slide, C_BG)

    # Top thin edge accent bar across whole slide (split crimson -> purple -> burgundy)
    add_rect(slide, Inches(0), Inches(0), Inches(4.5), Inches(0.055), fill=C_CRIMSON)
    add_rect(slide, Inches(4.5), Inches(0), Inches(4.4), Inches(0.055), fill=C_PURPLE)
    add_rect(slide, Inches(8.9), Inches(0), Inches(4.433), Inches(0.055), fill=C_BURGUNDY)

    # Subtle ambient glow circle inside top-right corner for depth
    add_oval(
        slide, Inches(9.65), Inches(0.14), Inches(3.45), Inches(3.45),
        fill=C_PURPLE, border=None, fill_alpha=5.0,
    )

    # Eyebrow accent tick + label
    add_rect(slide, MARGIN_X, Inches(0.49), Inches(0.28), Inches(0.045), fill=C_CRIMSON)
    add_textbox(
        slide, MARGIN_X + Inches(0.40), Inches(0.38), Inches(9.5), Inches(0.28),
        eyebrow.upper(), size=10.5, color=C_CRIMSON, bold=True, tracking=160,
        valign=MSO_ANCHOR.MIDDLE,
    )

    # Main Headline (28-32 pt bold)
    add_textbox(
        slide, MARGIN_X, Inches(0.73), CONTENT_W, Inches(0.62),
        headline, size=30, color=C_INK, bold=True, line_spacing=1.08,
    )

    # Subtle header divider
    add_line(slide, MARGIN_X, Inches(1.42), SLIDE_W - MARGIN_X, Inches(1.42), color=C_BORDER, width_pt=0.75)

    # Footer hairline & metadata
    add_line(slide, MARGIN_X, Inches(6.93), SLIDE_W - MARGIN_X, Inches(6.93), color=C_BORDER, width_pt=0.65)
    add_textbox(
        slide, MARGIN_X, Inches(7.02), Inches(8.5), Inches(0.28),
        "SHEETBRIDGE   ·   CODING DUCKS   ·   HYPERLEARNING WINTER HACKATHON 2026",
        size=10, color=C_MUTED, bold=False, tracking=90, valign=MSO_ANCHOR.MIDDLE,
    )
    add_textbox(
        slide, SLIDE_W - MARGIN_X - Inches(1.1), Inches(7.02), Inches(1.1), Inches(0.28),
        f"{slide_num:02d} / {total:02d}",
        size=10, color=C_MUTED, bold=True, align=PP_ALIGN.RIGHT, tracking=100, valign=MSO_ANCHOR.MIDDLE,
    )


# ---------------------------------------------------------------------------
# Minimal Geometric Vector Icon Builders (pure shapes, zero clip-art)
# ---------------------------------------------------------------------------
def draw_sheet_icon(slide, cx, cy, size, color=C_INK):
    """Crisp miniature spreadsheet grid icon centered at (cx, cy)."""
    w, h = size * 0.86, size * 0.72
    x0, y0 = cx - w / 2, cy - h / 2
    add_rect(slide, x0, y0, w, h, fill=None, border=color, border_pt=1.6, rounded=True, radius=0.12)
    # Header bar
    add_rect(slide, x0, y0, w, h * 0.28, fill=color, border=None)
    # Grid dividers
    add_line(slide, x0, y0 + h * 0.64, x0 + w, y0 + h * 0.64, color=color, width_pt=1.2)
    add_line(slide, x0 + w * 0.36, y0 + h * 0.28, x0 + w * 0.36, y0 + h, color=color, width_pt=1.2)
    add_line(slide, x0 + w * 0.68, y0 + h * 0.28, x0 + w * 0.68, y0 + h, color=color, width_pt=1.2)


def draw_crm_icon(slide, cx, cy, size, color=C_INK):
    """Minimal hub/contacts network icon centered at (cx, cy)."""
    d_big = size * 0.26
    d_sm = size * 0.18
    p_top = (cx, cy - size * 0.22)
    p_left = (cx - size * 0.28, cy + size * 0.20)
    p_right = (cx + size * 0.28, cy + size * 0.20)
    add_line(slide, p_top[0], p_top[1], p_left[0], p_left[1], color=color, width_pt=1.6)
    add_line(slide, p_top[0], p_top[1], p_right[0], p_right[1], color=color, width_pt=1.6)
    add_line(slide, p_left[0], p_left[1], p_right[0], p_right[1], color=color, width_pt=1.3)
    add_oval(slide, p_top[0] - d_big / 2, p_top[1] - d_big / 2, d_big, d_big, fill=color)
    add_oval(slide, p_left[0] - d_sm / 2, p_left[1] - d_sm / 2, d_sm, d_sm, fill=color)
    add_oval(slide, p_right[0] - d_sm / 2, p_right[1] - d_sm / 2, d_sm, d_sm, fill=color)


def draw_invoice_icon(slide, cx, cy, size, color=C_INK):
    """Minimal document/invoice icon centered at (cx, cy)."""
    w, h = size * 0.66, size * 0.84
    x0, y0 = cx - w / 2, cy - h / 2
    add_rect(slide, x0, y0, w, h, fill=None, border=color, border_pt=1.6, rounded=True, radius=0.10)
    # Top accent bar + lines
    add_rect(slide, x0 + w * 0.18, y0 + h * 0.20, w * 0.36, h * 0.09, fill=color)
    add_line(slide, x0 + w * 0.18, y0 + h * 0.45, x0 + w * 0.82, y0 + h * 0.45, color=color, width_pt=1.4)
    add_line(slide, x0 + w * 0.18, y0 + h * 0.62, x0 + w * 0.82, y0 + h * 0.62, color=color, width_pt=1.4)
    add_line(slide, x0 + w * 0.18, y0 + h * 0.79, x0 + w * 0.56, y0 + h * 0.79, color=color, width_pt=1.6)


def draw_clock_icon(slide, x, y, size, color=C_CRIMSON_HI):
    add_oval(slide, x, y, size, size, fill=None, border=color, border_pt=1.8)
    cx, cy = x + size / 2, y + size / 2
    add_line(slide, cx, cy, cx, cy - size * 0.28, color=color, width_pt=1.8)
    add_line(slide, cx, cy, cx + size * 0.22, cy + size * 0.10, color=color, width_pt=1.8)


def draw_alert_icon(slide, x, y, size, color=C_PURPLE_HI):
    tri = slide.shapes.add_shape(MSO_SHAPE.ISOSCELES_TRIANGLE, int(x), int(y + size * 0.06), int(size), int(size * 0.88))
    tri.fill.background()
    tri.line.color.rgb = color
    tri.line.width = Pt(1.8)
    disable_shadow(tri)
    cx = x + size / 2
    add_line(slide, cx, y + size * 0.36, cx, y + size * 0.64, color=color, width_pt=1.8)
    add_oval(slide, cx - size * 0.045, y + size * 0.72, size * 0.09, size * 0.09, fill=color)


def draw_delay_icon(slide, x, y, size, color=C_CRIMSON_HI):
    # Stalled payment bars icon
    add_rect(slide, x, y + size * 0.18, size, size * 0.64, fill=None, border=color, border_pt=1.6, rounded=True, radius=0.14)
    add_rect(slide, x + size * 0.12, y + size * 0.34, size * 0.30, size * 0.32, fill=color)
    add_rect(slide, x + size * 0.48, y + size * 0.34, size * 0.18, size * 0.32, fill=C_BURGUNDY)
    add_rect(slide, x + size * 0.72, y + size * 0.34, size * 0.14, size * 0.32, fill=C_BORDER_SOFT)


# ---------------------------------------------------------------------------
# Slide Builders
# ---------------------------------------------------------------------------
def build_slide_1(prs: Presentation) -> None:
    """Slide 1 — Title Slide."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide, C_BG)

    # Top thin gradient-feel accent line
    add_rect(slide, Inches(0), Inches(0), Inches(5.0), Inches(0.065), fill=C_CRIMSON)
    add_rect(slide, Inches(5.0), Inches(0), Inches(4.5), Inches(0.065), fill=C_PURPLE)
    add_rect(slide, Inches(9.5), Inches(0), Inches(3.833), Inches(0.065), fill=C_BURGUNDY)

    # Ambient deep glows on right side behind bridge graphic (kept strictly inside canvas)
    add_oval(slide, Inches(7.05), Inches(0.68), Inches(5.98), Inches(5.98), fill=C_PURPLE, fill_alpha=7.5)
    add_oval(slide, Inches(6.90), Inches(1.48), Inches(4.50), Inches(4.50), fill=C_CRIMSON, fill_alpha=8.0)
    add_oval(slide, Inches(9.45), Inches(0.48), Inches(3.55), Inches(3.55), fill=C_BURGUNDY, fill_alpha=18.0)

    # Subtle outer orbital arcs behind bridge nodes
    add_oval(
        slide, Inches(7.55), Inches(1.30), Inches(5.1), Inches(4.65),
        fill=None, border=C_BORDER_SOFT, border_pt=1.0, dashed=True, line_alpha=55.0,
    )
    add_oval(
        slide, Inches(8.15), Inches(1.90), Inches(3.9), Inches(3.45),
        fill=None, border=C_PURPLE_RIM, border_pt=0.85, line_alpha=50.0,
    )

    # Left-side Title Block
    add_rect(slide, MARGIN_X, Inches(1.75), Inches(0.46), Inches(0.055), fill=C_CRIMSON)
    add_textbox(
        slide, MARGIN_X, Inches(1.96), Inches(6.45), Inches(0.55),
        "OPEN INNOVATION WILDCARD TRACK\nHYPERLEARNING WINTER HACKATHON 2026",
        size=10.5, color=C_CRIMSON, bold=True, tracking=155, line_spacing=1.35,
    )

    add_textbox(
        slide, MARGIN_X, Inches(2.74), Inches(6.3), Inches(1.18),
        "SheetBridge",
        size=64, color=C_INK, bold=True, line_spacing=1.0,
    )

    # Short dual-accent bar beneath title
    add_rect(slide, MARGIN_X, Inches(3.95), Inches(1.55), Inches(0.07), fill=C_CRIMSON)
    add_rect(slide, MARGIN_X + Inches(1.62), Inches(3.95), Inches(0.75), Inches(0.07), fill=C_PURPLE)

    add_textbox(
        slide, MARGIN_X, Inches(4.24), Inches(5.9), Inches(0.95),
        "AI-Assisted Excel-to-CRM-to-Invoicing Pipeline",
        size=21.5, color=C_MUTED, bold=False, line_spacing=1.28,
    )

    # Quiet capability pills
    add_pill(
        slide, MARGIN_X, Inches(5.32), Inches(1.82), Inches(0.36),
        "SPREADSHEET-FIRST", fill=C_SURFACE, border=C_BORDER, text_color=C_MUTED, size=10, tracking=70,
    )
    add_pill(
        slide, MARGIN_X + Inches(1.96), Inches(5.32), Inches(1.85), Inches(0.36),
        "HUMAN-IN-THE-LOOP", fill=C_SURFACE, border=C_PURPLE_RIM, text_color=C_PURPLE_HI, size=10, tracking=70,
    )
    add_pill(
        slide, MARGIN_X + Inches(3.95), Inches(5.32), Inches(1.62), Inches(0.36),
        "FAULT-TOLERANT", fill=C_SURFACE, border=C_BURG_RIM, text_color=C_CRIMSON_HI, size=10, tracking=70,
    )

    # Right-side Abstract Bridge / 3-Node Graphic: Sheet -> CRM -> Invoice
    nodes = [
        # (cx, cy, label, sublabel, outer_color, core_fill, ring_color, icon_fn)
        (Inches(8.20), Inches(4.62), "Sheet",   "XLSX · CSV · AI", C_CRIMSON,  C_CRIMSON,  C_CRIMSON_HI, draw_sheet_icon),
        (Inches(10.05), Inches(3.38), "CRM",    "UPSERT SYNC",     C_PURPLE,   C_PURPLE,   C_PURPLE_HI,  draw_crm_icon),
        (Inches(11.88), Inches(2.14), "Invoice","AUTO DISPATCH",   C_BURGUNDY, C_BURGUNDY, C_CRIMSON_HI, draw_invoice_icon),
    ]

    # Bridge tracks connecting nodes (drawn BEFORE nodes so they terminate smoothly behind circles)
    for idx in range(2):
        x1, y1 = nodes[idx][0], nodes[idx][1]
        x2, y2 = nodes[idx + 1][0], nodes[idx + 1][1]
        # Outer faint rail
        add_line(slide, x1, y1, x2, y2, color=C_BORDER_SOFT, width_pt=5.5, alpha=45.0)
        # Inner vibrant glowing line
        line_clr = C_CRIMSON_HI if idx == 0 else C_PURPLE_HI
        add_line(slide, x1, y1, x2, y2, color=line_clr, width_pt=2.0)

    # Subtle midpoint connector badges along bridge rails
    add_oval(slide, Inches(9.01), Inches(3.88), Inches(0.24), Inches(0.24), fill=C_BG, border=C_CRIMSON_HI, border_pt=1.3)
    add_oval(slide, Inches(9.08), Inches(3.95), Inches(0.10), Inches(0.10), fill=C_CRIMSON_HI)
    add_oval(slide, Inches(10.85), Inches(2.64), Inches(0.24), Inches(0.24), fill=C_BG, border=C_PURPLE_HI, border_pt=1.3)
    add_oval(slide, Inches(10.92), Inches(2.71), Inches(0.10), Inches(0.10), fill=C_PURPLE_HI)

    # Draw glowing nodes + icons + clean labels
    for cx, cy, lbl, sublbl, outer_clr, core_fill, ring_clr, icon_fn in nodes:
        # Outer soft glow halo
        r_halo = Inches(1.88)
        add_oval(slide, cx - r_halo / 2, cy - r_halo / 2, r_halo, r_halo, fill=outer_clr, fill_alpha=14.0)
        # Mid translucent ring
        r_mid = Inches(1.42)
        add_oval(slide, cx - r_mid / 2, cy - r_mid / 2, r_mid, r_mid, fill=outer_clr, fill_alpha=24.0, border=ring_clr, border_pt=0.9, line_alpha=55.0)
        # Solid core node
        r_core = Inches(1.06)
        add_oval(slide, cx - r_core / 2, cy - r_core / 2, r_core, r_core, fill=core_fill, border=ring_clr, border_pt=1.8)
        # Geometric vector icon inside node
        icon_fn(slide, cx, cy, Inches(0.56), C_INK)

        # Label pill beneath node
        card_w, card_h = Inches(1.52), Inches(0.62)
        add_rect(
            slide, cx - card_w / 2, cy + Inches(0.76), card_w, card_h,
            fill=C_SURFACE, border=C_BORDER, border_pt=0.85, rounded=True, radius=0.18,
        )
        add_textbox(
            slide, cx - card_w / 2, cy + Inches(0.81), card_w, Inches(0.28),
            lbl, size=14, color=C_INK, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
        )
        add_textbox(
            slide, cx - card_w / 2, cy + Inches(1.09), card_w, Inches(0.22),
            sublbl, size=10, color=ring_clr, bold=True, align=PP_ALIGN.CENTER, tracking=70, valign=MSO_ANCHOR.MIDDLE,
        )

    # Bottom attribution strip
    add_line(slide, MARGIN_X, Inches(6.50), SLIDE_W - MARGIN_X, Inches(6.50), color=C_BORDER, width_pt=0.85)
    add_rich_textbox(
        slide, MARGIN_X, Inches(6.66), Inches(9.2), Inches(0.36),
        [
            ("Coding Ducks", 13.5, C_INK, True, False),
            ("   |   ", 13.5, C_CRIMSON, True, False),
            ("Aayush Hurmade  ·  Aryan Vishwakarma  ·  Rajveer Singh Markam", 13, C_MUTED, False, False),
        ],
        valign=MSO_ANCHOR.MIDDLE,
    )
    add_pill(
        slide, SLIDE_W - MARGIN_X - Inches(2.12), Inches(6.68), Inches(2.12), Inches(0.32),
        "PITCH DECK  ·  01 / 10", fill=C_SURFACE, border=C_BORDER, text_color=C_MUTED, size=10, tracking=70,
    )

    set_notes(
        slide,
        "Slide 1 — Opening (0:00–0:20)\n"
        "Hi judges! We're team Coding Ducks—Aayush, Aryan, and Rajveer—competing in the Open Innovation Wildcard Track. "
        "We built SheetBridge: an AI-assisted pipeline that bridges everyday spreadsheets directly to your CRM and invoicing workflow—without forcing teams to abandon Excel."
    )


def build_slide_2(prs: Presentation) -> None:
    """Slide 2 — 01 · The Problem."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "01 · The Problem", "Fragmented tools slow the work—and the cash.", 2)

    card_w = Inches(3.75)
    gap = Inches(0.361)
    card_y = Inches(1.88)
    card_h = Inches(4.12)

    problems = [
        {
            "num": "01",
            "title": "Wasted Hours",
            "body": "Teams repeatedly re-enter client and billing data across spreadsheets, CRMs, and invoicing tools.",
            "accent": C_CRIMSON,
            "badge_bg": C_CRIMSON_BG,
            "badge_fg": C_CRIMSON_HI,
            "icon": draw_clock_icon,
            "metric_label": "BOTTLENECK",
            "metric_text": "Sheet  →  Copy  →  CRM  →  Invoice",
        },
        {
            "num": "02",
            "title": "Costly Mistakes",
            "body": "Manual copy-paste creates duplicate records, mismatched client details, and billing errors.",
            "accent": C_PURPLE,
            "badge_bg": C_PURPLE_BG,
            "badge_fg": C_PURPLE_HI,
            "icon": draw_alert_icon,
            "metric_label": "FAILURE MODES",
            "metric_text": "Duplicates  ·  Typos  ·  Wrong Totals",
        },
        {
            "num": "03",
            "title": "Delayed Cash Flow",
            "body": "Disconnected handoffs and back-and-forth checks turn invoicing from minutes into days.",
            "accent": C_BURG_RIM,
            "badge_bg": C_BURG_BG,
            "badge_fg": C_CRIMSON_HI,
            "icon": draw_delay_icon,
            "metric_label": "REVENUE LAG",
            "metric_text": "Deal Closed   ·   Days Later   ·   Billed",
        },
    ]

    for i, item in enumerate(problems):
        x = MARGIN_X + i * (card_w + gap)
        # Main card
        add_rect(slide, x, card_y, card_w, card_h, fill=C_SURFACE, border=C_BORDER, border_pt=0.95, rounded=True, radius=0.05)
        # Top accent stripe
        add_rect(slide, x, card_y, card_w, Inches(0.08), fill=item["accent"])

        # Icon badge square
        ib_x, ib_y, ib_sz = x + Inches(0.32), card_y + Inches(0.38), Inches(0.68)
        add_rect(slide, ib_x, ib_y, ib_sz, ib_sz, fill=item["badge_bg"], border=item["accent"], border_pt=0.95, rounded=True, radius=0.18)
        item["icon"](slide, ib_x + Inches(0.15), ib_y + Inches(0.15), Inches(0.38), item["badge_fg"])

        # Index number on right
        add_textbox(
            slide, x + card_w - Inches(0.95), card_y + Inches(0.38), Inches(0.63), Inches(0.55),
            item["num"], size=28, color=C_BORDER_SOFT, bold=True, align=PP_ALIGN.RIGHT, valign=MSO_ANCHOR.MIDDLE,
        )

        # Card Title
        add_textbox(
            slide, x + Inches(0.32), card_y + Inches(1.36), card_w - Inches(0.64), Inches(0.46),
            item["title"], size=20.5, color=C_INK, bold=True,
        )

        # Accent mini rule
        add_rect(slide, x + Inches(0.32), card_y + Inches(1.88), Inches(0.55), Inches(0.045), fill=item["accent"])

        # Body text
        add_textbox(
            slide, x + Inches(0.32), card_y + Inches(2.04), card_w - Inches(0.64), Inches(1.06),
            item["body"], size=13.5, color=C_MUTED, line_spacing=1.26,
        )

        # Bottom symptom strip inside card
        strip_y = card_y + card_h - Inches(0.84)
        add_rect(
            slide, x + Inches(0.28), strip_y, card_w - Inches(0.56), Inches(0.56),
            fill=C_BG, border=C_BORDER, border_pt=0.75, rounded=True, radius=0.14,
        )
        add_textbox(
            slide, x + Inches(0.42), strip_y + Inches(0.07), card_w - Inches(0.84), Inches(0.20),
            item["metric_label"], size=10, color=item["badge_fg"], bold=True, tracking=90,
        )
        add_textbox(
            slide, x + Inches(0.42), strip_y + Inches(0.27), card_w - Inches(0.84), Inches(0.24),
            item["metric_text"], size=11, color=C_INK, bold=False,
        )

    # Bottom insight bar
    bar_y = Inches(6.22)
    add_rect(slide, MARGIN_X, bar_y, CONTENT_W, Inches(0.50), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.85, rounded=True, radius=0.16)
    add_rect(slide, MARGIN_X, bar_y + Inches(0.08), Inches(0.07), Inches(0.34), fill=C_CRIMSON)
    add_rich_textbox(
        slide, MARGIN_X + Inches(0.26), bar_y, CONTENT_W - Inches(0.52), Inches(0.50),
        [
            ("WHY IT PERSISTS:   ", 10.5, C_CRIMSON_HI, True, False),
            ("Spreadsheets are too flexible to give up—so manual copy-paste silently breaks the pipeline between deal close and getting paid.", 12, C_INK, False, False),
        ],
        valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 2 — The Problem (0:20–0:45)\n"
        "Small teams, agencies, and freelancers live in spreadsheets—and that's fine. The pain starts when the spreadsheet has to talk to a CRM and an invoicing app. "
        "Re-entering rows wastes hours every week. Copy-paste causes duplicates and billing errors. And every manual handoff drags invoicing from minutes into days."
    )


def build_slide_3(prs: Presentation) -> None:
    """Slide 3 — 02 · The Solution (Before vs After)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "02 · The Solution", "Keep the spreadsheet. Automate the handoffs.", 3)

    col_w = Inches(5.58)
    col_y = Inches(1.86)
    col_h = Inches(4.72)
    left_x = MARGIN_X
    right_x = SLIDE_W - MARGIN_X - col_w

    # --- LEFT CARD: BEFORE SHEETBRIDGE ---
    add_rect(slide, left_x, col_y, col_w, col_h, fill=C_SURFACE_DIM, border=C_BURGUNDY, border_pt=1.2, rounded=True, radius=0.04)
    add_rect(slide, left_x, col_y, col_w, Inches(0.09), fill=C_BURGUNDY)

    add_pill(
        slide, left_x + Inches(0.32), col_y + Inches(0.30), Inches(2.38), Inches(0.32),
        "BEFORE SHEETBRIDGE", fill=C_BURG_BG, border=C_BURG_RIM, text_color=C_MUTED, size=10.5, tracking=85,
    )
    add_textbox(
        slide, left_x + col_w - Inches(2.05), col_y + Inches(0.30), Inches(1.73), Inches(0.32),
        "MANUAL FLOW", size=10.5, color=C_MUTED, bold=True, align=PP_ALIGN.RIGHT, tracking=80, valign=MSO_ANCHOR.MIDDLE,
    )

    before_items = [
        ("Manual re-entry", "Copy-pasting client rows across Excel, CRM, and billing apps."),
        ("Unvalidated rows", "Broken emails, missing amounts, and typos slip straight through."),
        ("Duplicate CRM contacts", "Repeated imports create messy records and double-billing risk."),
        ("Slow manual invoicing", "Manual checks turn invoice dispatch from minutes into days."),
    ]
    row_y = col_y + Inches(0.80)
    row_step = Inches(0.82)
    for idx, (title, desc) in enumerate(before_items):
        ry = row_y + idx * row_step
        # Subtle cross dot icon
        dot = add_oval(slide, left_x + Inches(0.32), ry + Inches(0.06), Inches(0.34), Inches(0.34), fill=C_BURG_BG, border=C_BURG_RIM, border_pt=1.0)
        add_textbox(slide, left_x + Inches(0.32), ry + Inches(0.05), Inches(0.34), Inches(0.34), "×", size=14, color=C_CRIMSON_HI, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_textbox(slide, left_x + Inches(0.82), ry, col_w - Inches(1.14), Inches(0.28), title, size=15, color=C_INK, bold=True)
        add_textbox(slide, left_x + Inches(0.82), ry + Inches(0.28), col_w - Inches(1.14), Inches(0.38), desc, size=11.5, color=C_MUTED, line_spacing=1.16)
        if idx < 3:
            add_line(slide, left_x + Inches(0.82), ry + Inches(0.71), left_x + col_w - Inches(0.32), ry + Inches(0.71), color=C_BORDER, width_pt=0.6)

    # Bottom footer pill strip inside Left card
    add_rect(slide, left_x + Inches(0.30), col_y + col_h - Inches(0.58), col_w - Inches(0.60), Inches(0.38), fill=C_BURG_BG, border=C_BURGUNDY, border_pt=0.75, rounded=True, radius=0.22)
    add_textbox(slide, left_x + Inches(0.30), col_y + col_h - Inches(0.58), col_w - Inches(0.60), Inches(0.38),
                "HIGH FRICTION   ·   ERROR-PRONE   ·   NO AUDIT TRAIL",
                size=10, color=C_MUTED, bold=True, align=PP_ALIGN.CENTER, tracking=85, valign=MSO_ANCHOR.MIDDLE)

    # --- CENTER BRIDGE ARROW BADGE ---
    cx_mid = SLIDE_W / 2
    cy_mid = col_y + col_h / 2
    add_oval(slide, cx_mid - Inches(0.42), cy_mid - Inches(0.42), Inches(0.84), Inches(0.84), fill=C_PURPLE, fill_alpha=22.0)
    add_oval(slide, cx_mid - Inches(0.30), cy_mid - Inches(0.30), Inches(0.60), Inches(0.60), fill=C_CRIMSON, border=C_CRIMSON_HI, border_pt=1.4)
    add_textbox(slide, cx_mid - Inches(0.30), cy_mid - Inches(0.31), Inches(0.60), Inches(0.60), "→", size=22, color=C_INK, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    # --- RIGHT CARD: WITH SHEETBRIDGE ---
    add_rect(slide, right_x, col_y, col_w, col_h, fill=C_SURFACE, border=C_CRIMSON, border_pt=1.35, rounded=True, radius=0.04)
    # Dual accent top bar (crimson + electric purple)
    add_rect(slide, right_x, col_y, col_w / 2, Inches(0.09), fill=C_CRIMSON)
    add_rect(slide, right_x + col_w / 2, col_y, col_w / 2, Inches(0.09), fill=C_PURPLE)

    add_pill(
        slide, right_x + Inches(0.32), col_y + Inches(0.30), Inches(2.22), Inches(0.32),
        "WITH SHEETBRIDGE", fill=C_CRIMSON_BG, border=C_CRIMSON, text_color=C_CRIMSON_HI, size=10.5, tracking=85,
    )
    add_textbox(
        slide, right_x + col_w - Inches(2.55), col_y + Inches(0.30), Inches(2.23), Inches(0.32),
        "AUTOMATED + GATED", size=10.5, color=C_PURPLE_HI, bold=True, align=PP_ALIGN.RIGHT, tracking=75, valign=MSO_ANCHOR.MIDDLE,
    )

    after_items = [
        ("AI-assisted row drafting", "Turn plain-English prompts into structured rows inside Excel."),
        ("Automated validation & deduplication", "Schema checks and duplicate flags run before any sync."),
        ("Human approval gate", "Review and sign off every batch before records are changed."),
        ("Instant CRM sync & invoicing", "Upsert clients, generate itemized invoices, and track delivery."),
    ]
    for idx, (title, desc) in enumerate(after_items):
        ry = row_y + idx * row_step
        clr_bg = C_CRIMSON_BG if idx % 2 == 0 else C_PURPLE_BG
        clr_bd = C_CRIMSON if idx % 2 == 0 else C_PURPLE
        clr_fg = C_CRIMSON_HI if idx % 2 == 0 else C_PURPLE_HI
        add_oval(slide, right_x + Inches(0.32), ry + Inches(0.06), Inches(0.34), Inches(0.34), fill=clr_bg, border=clr_bd, border_pt=1.0)
        add_textbox(slide, right_x + Inches(0.32), ry + Inches(0.05), Inches(0.34), Inches(0.34), "▸", size=14, color=clr_fg, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
        add_textbox(slide, right_x + Inches(0.82), ry, col_w - Inches(1.14), Inches(0.28), title, size=15, color=C_INK, bold=True)
        add_textbox(slide, right_x + Inches(0.82), ry + Inches(0.28), col_w - Inches(1.14), Inches(0.38), desc, size=11.5, color=C_MUTED, line_spacing=1.16)
        if idx < 3:
            add_line(slide, right_x + Inches(0.82), ry + Inches(0.71), right_x + col_w - Inches(0.32), ry + Inches(0.71), color=C_BORDER, width_pt=0.6)

    # Bottom footer pill strip inside Right card
    add_rect(slide, right_x + Inches(0.30), col_y + col_h - Inches(0.58), col_w - Inches(0.60), Inches(0.38), fill=C_PURPLE_BG, border=C_PURPLE, border_pt=0.75, rounded=True, radius=0.22)
    add_textbox(slide, right_x + Inches(0.30), col_y + col_h - Inches(0.58), col_w - Inches(0.60), Inches(0.38),
                "ZERO RE-ENTRY   ·   FULL CONTROL   ·   AUDITABLE & SAFE",
                size=10, color=C_PURPLE_HI, bold=True, align=PP_ALIGN.CENTER, tracking=85, valign=MSO_ANCHOR.MIDDLE)

    set_notes(
        slide,
        "Slide 3 — The Solution (0:45–1:10)\n"
        "Our core philosophy is simple: keep the spreadsheet, automate the handoffs. "
        "Instead of manual re-entry, unvalidated imports, and duplicate CRM contacts, SheetBridge layers AI drafting, automated validation, "
        "a human approval gate, and instant CRM-to-invoice execution right on top of your familiar grid."
    )


def build_slide_4(prs: Presentation) -> None:
    """Slide 4 — 03 · End-to-End Workflow (5-step horizontal pipeline)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "03 · End-to-End Workflow", "From rough notes to sent invoice—with control.", 4)

    steps = [
        ("1", "Draft /\nUpload", "Excel .xlsx / .csv or\nAI prompt-to-row\ndrafting", "INPUT", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI, False),
        ("2", "Validate &\nDeduplicate", "Schema checks,\nmissing fields &\nduplicate detection", "CHECKS", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI, False),
        ("3", "Human\nApproval Gate", "Row-level or batch\nApprove / Reject\nreview queue", "SIGN-OFF", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI, True),
        ("4", "Sync to\nCRM", "Upsert client\nprofiles & linked\ndeal records", "UPSERT", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI, False),
        ("5", "Generate &\nSend Invoice", "Itemized invoice\nwith live delivery\nstatus tracking", "DISPATCH", C_BURG_RIM, C_BURG_BG, C_CRIMSON_HI, False),
    ]

    card_w = Inches(2.14)
    gap = Inches(0.318)
    base_y = Inches(2.24)
    card_h = Inches(3.02)

    # Background spine line connecting all 5 step circles
    spine_y = Inches(2.68)
    add_line(
        slide,
        MARGIN_X + card_w / 2, spine_y,
        SLIDE_W - MARGIN_X - card_w / 2, spine_y,
        color=C_BORDER_SOFT, width_pt=2.0,
    )

    for i, (num, title, desc, tag, accent, bg_tint, fg_hi, featured) in enumerate(steps):
        x = MARGIN_X + i * (card_w + gap)
        y = base_y - Inches(0.18) if featured else base_y
        h = card_h + Inches(0.36) if featured else card_h

        # Featured highlight halo behind step 3 (Approval Gate)
        if featured:
            add_rect(
                slide, x - Inches(0.06), y - Inches(0.06), card_w + Inches(0.12), h + Inches(0.12),
                fill=C_CRIMSON, alpha=14.0, border=C_CRIMSON_HI, border_pt=0.8, rounded=True, radius=0.06,
            )

        # Card container
        add_rect(
            slide, x, y, card_w, h,
            fill=C_SURFACE_ALT if featured else C_SURFACE,
            border=C_CRIMSON if featured else C_BORDER,
            border_pt=1.5 if featured else 0.9,
            rounded=True, radius=0.06,
        )
        add_rect(slide, x, y, card_w, Inches(0.075), fill=accent)

        if featured:
            add_pill(
                slide, x + Inches(0.36), y - Inches(0.15), card_w - Inches(0.72), Inches(0.28),
                "CONTROL GATE", fill=C_CRIMSON, border=C_CRIMSON_HI, text_color=C_INK, size=10, tracking=85,
            )

        # Number circle badge
        d = Inches(0.56)
        cx = x + card_w / 2
        cy = y + Inches(0.54)
        add_oval(slide, cx - d / 2, cy - d / 2, d, d, fill=accent, border=fg_hi, border_pt=1.3)
        add_textbox(slide, cx - d / 2, cy - d / 2, d, d, num, size=16, color=C_INK, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

        # Title
        add_textbox(
            slide, x + Inches(0.16), y + Inches(0.96), card_w - Inches(0.32), Inches(0.68),
            title, size=15.5, color=C_INK, bold=True, align=PP_ALIGN.CENTER, line_spacing=1.12, valign=MSO_ANCHOR.MIDDLE,
        )

        # Thin center divider
        add_line(slide, x + Inches(0.45), y + Inches(1.70), x + card_w - Inches(0.45), y + Inches(1.70), color=C_BORDER_SOFT, width_pt=0.75)

        # Description
        add_textbox(
            slide, x + Inches(0.18), y + Inches(1.78), card_w - Inches(0.36), Inches(0.68),
            desc, size=12, color=C_MUTED, align=PP_ALIGN.CENTER, line_spacing=1.20,
        )

        # Bottom tag pill
        pill_y = y + h - Inches(0.44)
        add_pill(
            slide, x + Inches(0.38), pill_y, card_w - Inches(0.76), Inches(0.28),
            tag, fill=bg_tint, border=accent, text_color=fg_hi, size=10, tracking=80,
        )

        # Horizontal connector chevron between cards
        if i < 4:
            ch_x = x + card_w + Inches(0.068)
            ch_y = base_y + Inches(1.38)
            add_chevron(slide, ch_x, ch_y, Inches(0.18), Inches(0.28), fill=accent)

    # Dashed error-isolation connector lines from Validate (2), Sync (4), Invoice (5) down to callout bar
    bar_y = Inches(5.88)
    for idx in (1, 3, 4):
        cx = MARGIN_X + idx * (card_w + gap) + card_w / 2
        y_start = base_y + card_h + Inches(0.03)
        add_line(slide, cx, y_start, cx, bar_y - Inches(0.18), color=C_BURG_RIM, width_pt=1.0, dashed=True)
        add_oval(slide, cx - Inches(0.045), y_start - Inches(0.045), Inches(0.09), Inches(0.09), fill=C_CRIMSON_HI)

    # Horizontal retry-bus line joining the three dashed drops
    bus_x1 = MARGIN_X + 1 * (card_w + gap) + card_w / 2
    bus_x2 = MARGIN_X + 4 * (card_w + gap) + card_w / 2
    add_line(slide, bus_x1, bar_y - Inches(0.18), bus_x2, bar_y - Inches(0.18), color=C_BURG_RIM, width_pt=1.0, dashed=True)
    add_line(slide, SLIDE_W / 2, bar_y - Inches(0.18), SLIDE_W / 2, bar_y, color=C_CRIMSON_HI, width_pt=1.2, arrow_end=True)

    # Bottom fault-tolerant callout bar
    add_rect(slide, MARGIN_X, bar_y, CONTENT_W, Inches(0.76), fill=C_SURFACE_ALT, border=C_BURG_RIM, border_pt=1.0, rounded=True, radius=0.14)
    add_rect(slide, MARGIN_X, bar_y, Inches(0.09), Inches(0.76), fill=C_CRIMSON)
    add_pill(
        slide, MARGIN_X + Inches(0.28), bar_y + Inches(0.22), Inches(2.62), Inches(0.32),
        "FAULT-TOLERANT BY DESIGN", fill=C_CRIMSON_BG, border=C_CRIMSON, text_color=C_CRIMSON_HI, size=10, tracking=70,
    )
    add_textbox(
        slide, MARGIN_X + Inches(3.10), bar_y + Inches(0.08), CONTENT_W - Inches(3.34), Inches(0.60),
        "Built-in error logging isolates failed rows for one-click retry without stopping the rest of the batch.",
        size=13.5, color=C_INK, bold=False, valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 4 — End-to-End Workflow (1:10–1:40)\n"
        "Here's the five-step pipeline. First, users upload an Excel or CSV file—or draft rows with a natural-language prompt. "
        "Second, schema validation and deduplication catch bad data immediately. Third—our centerpiece—a Human Approval Gate lets teams approve or reject rows before anything changes. "
        "Then clean records upsert into the CRM and trigger itemized invoices. If any single row fails, error logging isolates it for one-click retry without halting the rest of the batch."
    )


def build_slide_5(prs: Presentation) -> None:
    """Slide 5 — 04 · What Makes It Different: AI Drafting + Approval Gate."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "04 · What Makes It Different", "Speed of AI. Safety of human sign-off.", 5)

    # --- LEFT: MOCK UI WINDOW CARD ---
    ui_x = MARGIN_X
    ui_y = Inches(1.80)
    ui_w = Inches(6.92)
    ui_h = Inches(4.82)

    add_rect(slide, ui_x, ui_y, ui_w, ui_h, fill=C_SURFACE, border=C_PURPLE_RIM, border_pt=1.2, rounded=True, radius=0.035)
    # Window title bar
    add_rect(slide, ui_x, ui_y, ui_w, Inches(0.46), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.6)
    # 3 strict-palette window dots (NO GREEN!)
    for idx, dclr in enumerate((C_CRIMSON, C_PURPLE, C_BURG_RIM)):
        add_oval(slide, ui_x + Inches(0.22 + idx * 0.22), ui_y + Inches(0.165), Inches(0.13), Inches(0.13), fill=dclr)
    add_textbox(
        slide, ui_x + Inches(0.95), ui_y + Inches(0.08), Inches(4.2), Inches(0.30),
        "SheetBridge  ·  AI Draft Bar & Approval Queue",
        size=10.5, color=C_MUTED, bold=True, tracking=40, valign=MSO_ANCHOR.MIDDLE,
    )
    add_pill(
        slide, ui_x + ui_w - Inches(1.66), ui_y + Inches(0.105), Inches(1.46), Inches(0.25),
        "STAGING MODE", fill=C_PURPLE_BG, border=C_PURPLE, text_color=C_PURPLE_HI, size=10, tracking=50,
    )

    # Prompt Input Box
    px, py, pw, ph = ui_x + Inches(0.28), ui_y + Inches(0.68), ui_w - Inches(0.56), Inches(0.96)
    add_rect(slide, px, py, pw, ph, fill=C_BG, border=C_PURPLE, border_pt=1.1, rounded=True, radius=0.10)
    add_pill(slide, px + Inches(0.16), py + Inches(0.12), Inches(1.28), Inches(0.23), "PROMPT INPUT", fill=C_PURPLE_BG, border=C_PURPLE_RIM, text_color=C_PURPLE_HI, size=10, tracking=60)
    add_textbox(
        slide, px + Inches(0.16), py + Inches(0.41), pw - Inches(1.78), Inches(0.46),
        "\"Bill Acme Corp $1,200 for UI audit, billing@acme.io, due Friday\"",
        size=12.5, color=C_INK, italic=True, line_spacing=1.18, valign=MSO_ANCHOR.MIDDLE,
    )
    add_pill(
        slide, px + pw - Inches(1.50), py + Inches(0.32), Inches(1.34), Inches(0.36),
        "Draft Row →", fill=C_CRIMSON, border=C_CRIMSON_HI, text_color=C_INK, size=10.5, tracking=30,
    )

    # Downward transformation connector
    mid_x = ui_x + ui_w / 2
    add_line(slide, mid_x, py + ph + Inches(0.02), mid_x, py + ph + Inches(0.38), color=C_PURPLE_HI, width_pt=1.6, arrow_end=True)
    add_pill(
        slide, mid_x + Inches(0.14), py + ph + Inches(0.07), Inches(2.78), Inches(0.24),
        "PARSED INTO STRUCTURED ROW", fill=C_SURFACE_ALT, border=C_BORDER, text_color=C_MUTED, size=10, tracking=35,
    )

    # Structured Draft Table inside Mock UI
    tx, ty, tw = ui_x + Inches(0.28), py + ph + Inches(0.46), ui_w - Inches(0.56)
    cols = [
        ("CLIENT", 1.24),
        ("EMAIL", 1.62),
        ("AMOUNT", 1.12),
        ("DUE", 0.76),
        ("STATUS", 1.62),
    ]
    # Header row
    add_rect(slide, tx, ty, tw, Inches(0.36), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.75)
    cx = tx
    for label, cw in cols:
        add_textbox(slide, cx + Inches(0.10), ty, Inches(cw) - Inches(0.14), Inches(0.36), label, size=10, color=C_MUTED, bold=True, tracking=70, valign=MSO_ANCHOR.MIDDLE)
        cx += Inches(cw)

    # Row 1 — Valid AI Draft (Acme Corp)
    r1y = ty + Inches(0.36)
    add_rect(slide, tx, r1y, tw, Inches(0.48), fill=C_BG, border=C_PURPLE_RIM, border_pt=0.9)
    r1_vals = ["Acme Corp", "billing@acme.io", "$1,200", "Friday"]
    cx = tx
    for idx, val in enumerate(r1_vals):
        cw = Inches(cols[idx][1])
        add_textbox(slide, cx + Inches(0.10), r1y, cw - Inches(0.14), Inches(0.48), val, size=12, color=C_INK, bold=(idx == 0), valign=MSO_ANCHOR.MIDDLE)
        cx += cw
    add_pill(slide, cx + Inches(0.12), r1y + Inches(0.105), Inches(1.26), Inches(0.27), "DRAFT", fill=C_PURPLE_BG, border=C_PURPLE, text_color=C_PURPLE_HI, size=10, tracking=70)

    # ai_notes sub-bar attached to Row 1
    ny = r1y + Inches(0.48)
    add_rect(slide, tx, ny, tw, Inches(0.40), fill=C_PURPLE_BG, border=C_PURPLE_RIM, border_pt=0.75)
    add_rich_textbox(
        slide, tx + Inches(0.12), ny, tw - Inches(0.24), Inches(0.40),
        [
            ("ai_notes:  ", 10.5, C_PURPLE_HI, True, False),
            ("Service \"UI audit\" inferred  ·  Email valid  ·  Awaiting human approval", 10.5, C_INK, False, False),
        ],
        valign=MSO_ANCHOR.MIDDLE,
    )

    # Row 2 — Flagged row demonstrating visual validation
    r2y = ny + Inches(0.48)
    add_rect(slide, tx, r2y, tw, Inches(0.46), fill=C_CRIMSON_BG, border=C_CRIMSON, border_pt=0.9)
    r2_vals = ["Nova Studio", "billing@invalid", "— missing", "—"]
    cx = tx
    for idx, val in enumerate(r2_vals):
        cw = Inches(cols[idx][1])
        clr = C_CRIMSON_HI if idx in (1, 2) else C_INK
        add_textbox(slide, cx + Inches(0.10), r2y, cw - Inches(0.14), Inches(0.46), val, size=11.5, color=clr, bold=(idx == 0), valign=MSO_ANCHOR.MIDDLE)
        cx += cw
    add_pill(slide, cx + Inches(0.12), r2y + Inches(0.095), Inches(1.26), Inches(0.27), "FLAGGED", fill=C_BURG_BG, border=C_CRIMSON_HI, text_color=C_CRIMSON_HI, size=10, tracking=70)

    # Action bar at bottom of Mock UI card
    ay = ui_y + ui_h - Inches(0.64)
    add_line(slide, ui_x + Inches(0.28), ay - Inches(0.06), ui_x + ui_w - Inches(0.28), ay - Inches(0.06), color=C_BORDER, width_pt=0.7)
    add_textbox(
        slide, ui_x + Inches(0.28), ay + Inches(0.04), Inches(3.2), Inches(0.42),
        "1 valid draft ready  ·  1 row held for fix",
        size=11.5, color=C_MUTED, valign=MSO_ANCHOR.MIDDLE,
    )
    add_pill(
        slide, ui_x + ui_w - Inches(2.92), ay + Inches(0.07), Inches(1.12), Inches(0.36),
        "Reject", fill=C_BURG_BG, border=C_BURG_RIM, text_color=C_MUTED, size=11, tracking=30,
    )
    add_pill(
        slide, ui_x + ui_w - Inches(1.68), ay + Inches(0.07), Inches(1.40), Inches(0.36),
        "Approve Valid", fill=C_CRIMSON, border=C_CRIMSON_HI, text_color=C_INK, size=11, tracking=20,
    )

    # --- RIGHT: THREE VALUE PILLARS ---
    rx = ui_x + ui_w + Inches(0.42)
    rw = SLIDE_W - MARGIN_X - rx  # 4.633 in

    add_textbox(slide, rx, ui_y, rw, Inches(0.30), "WHY THE APPROVAL GATE MATTERS", size=10.5, color=C_CRIMSON, bold=True, tracking=130)

    pillars = [
        ("01", "No blind overwrites", "Drafts sit in an isolated staging queue and never mutate approved or sent records.", C_CRIMSON),
        ("02", "Visual error flagging", "Invalid emails, missing amounts, and duplicate clients are caught and highlighted before sync.", C_PURPLE),
        ("03", "Audit trail & idempotency", "Unique idempotency keys and full event logs guarantee zero accidental double-billing.", C_BURG_RIM),
    ]

    py_start = ui_y + Inches(0.42)
    p_h = Inches(1.09)
    p_gap = Inches(0.15)
    for i, (num, title, desc, accent) in enumerate(pillars):
        cy = py_start + i * (p_h + p_gap)
        add_rect(slide, rx, cy, rw, p_h, fill=C_SURFACE, border=C_BORDER, border_pt=0.9, rounded=True, radius=0.08)
        add_rect(slide, rx, cy, Inches(0.08), p_h, fill=accent)
        add_textbox(slide, rx + Inches(0.24), cy + Inches(0.15), Inches(0.38), Inches(0.32), num, size=15, color=accent if accent != C_BURG_RIM else C_CRIMSON_HI, bold=True)
        add_textbox(slide, rx + Inches(0.68), cy + Inches(0.13), rw - Inches(0.88), Inches(0.32), title, size=16.5, color=C_INK, bold=True)
        add_textbox(slide, rx + Inches(0.24), cy + Inches(0.49), rw - Inches(0.44), Inches(0.50), desc, size=12.5, color=C_MUTED, line_spacing=1.20)

    # Bottom crisp anchor quote card
    qy = ui_y + ui_h - Inches(0.54)
    add_rect(slide, rx, qy, rw, Inches(0.54), fill=C_SURFACE_ALT, border=C_CRIMSON, border_pt=0.9, rounded=True, radius=0.14)
    add_textbox(
        slide, rx + Inches(0.12), qy, rw - Inches(0.24), Inches(0.54),
        "AI proposes.  Humans approve.  SheetBridge executes.",
        size=11.5, color=C_INK, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 5 — AI Drafting + Approval Gate (1:40–2:15)\n"
        "This is what sets SheetBridge apart from blind automation scripts. On the left, a user types a plain-English note—'Bill Acme Corp $1,200 for UI audit'—and AI parses it into a structured Draft row with ai_notes explaining what it inferred. "
        "Notice the second row: bad email and missing amount are flagged visually right beside it. "
        "Drafts never overwrite approved records, and idempotency keys ensure you can never accidentally double-bill a client."
    )


def build_slide_6(prs: Presentation) -> None:
    """Slide 6 — 05 · Modular 5-Part Architecture (clean 2×3 grid)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "05 · Modular Architecture", "Built in 5 decoupled modules. Ready to demo.", 6)

    card_w = Inches(3.75)
    card_h = Inches(2.18)
    gap_x = Inches(0.361)
    gap_y = Inches(0.34)
    start_y = Inches(1.86)

    modules = [
        ("M1", "Spreadsheet + AI Layer", "Editable grid, .xlsx / .csv I/O, and /api/ai/draft-rows endpoint.", "Prompts / Files  →  Draft Rows", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI),
        ("M2", "Validation & Approval Gate", "Schema rules with draft → pending → approved state machine.", "Draft Rows  →  Approved Batch", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI),
        ("M3", "CRM Sync Engine", "Built-in mock CRM for demo + modular adapter for HubSpot / Zoho.", "Approved Batch  →  Client ID", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI),
        ("M4", "Invoice Generator & Sender", "Itemized PDF-style preview, dispatch engine & delivery status.", "Client ID  →  Invoice & Status", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI),
        ("M5", "Audit Logs & Retry Queue", "SQLite / JSON state, idempotency keys & isolated row retries.", "Events  →  Safe Replay Queue", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI),
    ]

    for idx, (code, title, desc, io_flow, accent, bg_tint, fg_hi) in enumerate(modules):
        row = idx // 3
        col = idx % 3
        x = MARGIN_X + col * (card_w + gap_x)
        y = start_y + row * (card_h + gap_y)

        add_rect(slide, x, y, card_w, card_h, fill=C_SURFACE, border=C_BORDER, border_pt=0.95, rounded=True, radius=0.05)
        add_rect(slide, x, y, card_w, Inches(0.07), fill=accent)

        add_pill(slide, x + Inches(0.24), y + Inches(0.24), Inches(0.62), Inches(0.30), code, fill=bg_tint, border=accent, text_color=fg_hi, size=10.5, tracking=70)
        add_textbox(slide, x + Inches(1.00), y + Inches(0.23), card_w - Inches(1.24), Inches(0.32), "MODULE", size=10, color=C_MUTED, bold=True, align=PP_ALIGN.RIGHT, tracking=90, valign=MSO_ANCHOR.MIDDLE)

        add_textbox(slide, x + Inches(0.24), y + Inches(0.68), card_w - Inches(0.48), Inches(0.36), title, size=16.5, color=C_INK, bold=True)
        add_textbox(slide, x + Inches(0.24), y + Inches(1.06), card_w - Inches(0.48), Inches(0.56), desc, size=12, color=C_MUTED, line_spacing=1.22)

        # Clean I/O chip at bottom
        add_rect(slide, x + Inches(0.24), y + card_h - Inches(0.48), card_w - Inches(0.48), Inches(0.32), fill=C_BG, border=C_BORDER, border_pt=0.75, rounded=True, radius=0.20)
        add_textbox(slide, x + Inches(0.36), y + card_h - Inches(0.48), card_w - Inches(0.72), Inches(0.32), io_flow, size=10.5, color=fg_hi, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

    # Slot 6: Clean Architectural Principle Card to balance 2×3 grid
    x6 = MARGIN_X + 2 * (card_w + gap_x)
    y6 = start_y + 1 * (card_h + gap_y)
    add_rect(slide, x6, y6, card_w, card_h, fill=C_SURFACE_ALT, border=C_PURPLE_RIM, border_pt=1.2, rounded=True, radius=0.05)
    add_rect(slide, x6, y6, card_w / 2, Inches(0.07), fill=C_CRIMSON)
    add_rect(slide, x6 + card_w / 2, y6, card_w / 2, Inches(0.07), fill=C_PURPLE)

    add_pill(slide, x6 + Inches(0.24), y6 + Inches(0.24), Inches(1.88), Inches(0.30), "ADAPTER PATTERN", fill=C_BURG_BG, border=C_BURG_RIM, text_color=C_CRIMSON_HI, size=10, tracking=65)
    add_textbox(slide, x6 + Inches(0.24), y6 + Inches(0.68), card_w - Inches(0.48), Inches(0.36), "Swap Mocks for Live APIs", size=16.5, color=C_INK, bold=True)
    add_textbox(slide, x6 + Inches(0.24), y6 + Inches(1.06), card_w - Inches(0.48), Inches(0.56), "Clean JSON contracts let you swap demo mocks for live APIs cleanly.", size=12, color=C_MUTED, line_spacing=1.22)

    # Mini flow strip inside slot 6
    add_rect(slide, x6 + Inches(0.24), y6 + card_h - Inches(0.48), card_w - Inches(0.48), Inches(0.32), fill=C_BG, border=C_PURPLE_RIM, border_pt=0.75, rounded=True, radius=0.20)
    add_textbox(slide, x6 + Inches(0.24), y6 + card_h - Inches(0.48), card_w - Inches(0.48), Inches(0.32), "M1  →  M2  →  M3  →  M4  ·  M5 LOGS ALL", size=10, color=C_INK, bold=True, align=PP_ALIGN.CENTER, tracking=50, valign=MSO_ANCHOR.MIDDLE)

    # Subtle horizontal arrows between row 1 cards (M1 -> M2 -> M3)
    for col in range(2):
        ax = MARGIN_X + (col + 1) * card_w + col * gap_x + Inches(0.08)
        ay = start_y + card_h / 2 - Inches(0.11)
        add_chevron(slide, ax, ay, Inches(0.20), Inches(0.22), fill=C_CRIMSON_HI if col == 0 else C_PURPLE_HI)
    # Arrow between M4 -> M5
    add_chevron(slide, MARGIN_X + card_w + Inches(0.08), start_y + card_h + gap_y + card_h / 2 - Inches(0.11), Inches(0.20), Inches(0.22), fill=C_PURPLE_HI)

    set_notes(
        slide,
        "Slide 6 — Modular 5-Part Architecture (2:15–2:45)\n"
        "Under the hood, SheetBridge is split into five decoupled modules. "
        "M1 handles the grid, Excel/CSV I/O, and the AI drafting endpoint. M2 enforces schema validation and the approval state machine. "
        "M3 runs CRM sync behind a modular adapter—mocked today, ready for HubSpot or Zoho tomorrow. M4 renders and dispatches itemized invoices. "
        "And M5 persists SQLite/JSON audit logs, idempotency keys, and an isolated retry queue."
    )


def build_slide_7(prs: Presentation) -> None:
    """Slide 7 — 06 · Live Demo Flow (Hackathon MVP, 60-second storyboard)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "06 · Live Demo Flow · Hackathon MVP", "One cohesive loop—live in 60 seconds.", 7)

    # Top 60-second progress timeline bar
    tl_y = Inches(1.78)
    seg_w = Inches(2.76)
    gap = Inches(0.311)
    times = [("0 – 15 s", C_CRIMSON), ("15 – 30 s", C_PURPLE), ("30 – 45 s", C_CRIMSON), ("45 – 60 s", C_BURG_RIM)]
    for i, (tlabel, clr) in enumerate(times):
        sx = MARGIN_X + i * (seg_w + gap)
        add_rect(slide, sx, tl_y + Inches(0.18), seg_w, Inches(0.09), fill=clr, rounded=True, radius=0.4)
        add_textbox(slide, sx, tl_y - Inches(0.06), seg_w, Inches(0.22), tlabel, size=10.5, color=C_MUTED, bold=True, align=PP_ALIGN.CENTER, tracking=90)

    # 4-step storyboard cards
    cy = Inches(2.26)
    ch = Inches(3.64)
    storyboard = [
        ("01", "Draft or Load", "Load demo rows or type a prompt in the AI Draft Bar.", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI, "PROMPT / GRID", "“Bill Acme Corp $1,200…”"),
        ("02", "Validate Batch", "Trigger validation—watch a bad row get caught while valid rows queue.", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI, "LIVE CHECK", "2 Queued   ·   1 Flagged"),
        ("03", "Approve & Execute", "Click Approve & Execute on the valid batch.", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI, "HUMAN GATE", "Approve & Execute →"),
        ("04", "Inspect Live Output", "Inspect the newly created CRM client record, generated invoice ID, and live audit log.", C_BURG_RIM, C_BURG_BG, C_CRIMSON_HI, "SYNCED & LOGGED", "CRM #204  ·  INV-1084"),
    ]

    for i, (num, title, body, accent, bg_tint, fg_hi, mock_label, mock_val) in enumerate(storyboard):
        x = MARGIN_X + i * (seg_w + gap)
        add_rect(slide, x, cy, seg_w, ch, fill=C_SURFACE, border=C_BORDER, border_pt=0.95, rounded=True, radius=0.05)
        add_rect(slide, x, cy, seg_w, Inches(0.075), fill=accent)

        # Big crisp step circle
        d = Inches(0.62)
        add_oval(slide, x + Inches(0.24), cy + Inches(0.30), d, d, fill=bg_tint, border=accent, border_pt=1.3)
        add_textbox(slide, x + Inches(0.24), cy + Inches(0.30), d, d, num, size=18, color=fg_hi, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)

        add_textbox(slide, x + Inches(0.24), cy + Inches(1.14), seg_w - Inches(0.48), Inches(0.38), title, size=17, color=C_INK, bold=True)
        add_textbox(slide, x + Inches(0.24), cy + Inches(1.56), seg_w - Inches(0.48), Inches(1.04), body, size=12.5, color=C_MUTED, line_spacing=1.24)

        # Mini UI preview box inside each storyboard card
        my = cy + ch - Inches(0.86)
        add_rect(slide, x + Inches(0.22), my, seg_w - Inches(0.44), Inches(0.62), fill=C_BG, border=accent, border_pt=0.9, rounded=True, radius=0.14)
        add_textbox(slide, x + Inches(0.34), my + Inches(0.08), seg_w - Inches(0.68), Inches(0.18), mock_label, size=10, color=fg_hi, bold=True, tracking=70)
        if i == 2:
            # Highlight Approve CTA button visual
            add_pill(slide, x + Inches(0.36), my + Inches(0.28), seg_w - Inches(0.72), Inches(0.27), mock_val, fill=C_CRIMSON, border=C_CRIMSON_HI, text_color=C_INK, size=10.5, tracking=20)
        else:
            add_textbox(slide, x + Inches(0.34), my + Inches(0.28), seg_w - Inches(0.68), Inches(0.26), mock_val, size=11, color=C_INK, bold=True, valign=MSO_ANCHOR.MIDDLE)

        # Right-pointing chevron between storyboard cards
        if i < 3:
            add_chevron(slide, x + seg_w + Inches(0.068), cy + ch / 2 - Inches(0.14), Inches(0.175), Inches(0.28), fill=accent)

    # Bottom summary strip
    bar_y = Inches(6.18)
    add_rect(slide, MARGIN_X, bar_y, CONTENT_W, Inches(0.52), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.85, rounded=True, radius=0.16)
    add_rect(slide, MARGIN_X, bar_y + Inches(0.09), Inches(0.07), Inches(0.34), fill=C_PURPLE)
    add_rich_textbox(
        slide, MARGIN_X + Inches(0.26), bar_y, CONTENT_W - Inches(0.52), Inches(0.52),
        [
            ("WHAT JUDGES SEE:   ", 10.5, C_PURPLE_HI, True, False),
            ("Live end-to-end execution—catching bad data, syncing valid rows, generating an invoice, and writing the audit log.", 12, C_INK, False, False),
        ],
        valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 7 — Live Demo Flow (2:45–3:10)\n"
        "In our 60-second live demo, you'll see the entire loop run end to end. "
        "We start by loading demo rows or drafting one with a prompt. Next we trigger validation—one bad row gets caught while clean rows queue up. "
        "Then we click Approve & Execute on the valid batch, and immediately inspect the new CRM record, generated invoice ID, and live audit log."
    )


def build_slide_8(prs: Presentation) -> None:
    """Slide 8 — 07 · Target Value & Audience (2×2 layout for visual variety)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "07 · Target Value & Audience", "Less admin. Cleaner records. Faster billing.", 8)

    card_w = Inches(5.80)
    card_h = Inches(1.86)
    gap_x = Inches(0.373)
    gap_y = Inches(0.30)
    start_y = Inches(1.84)

    cards = [
        ("Time Saved", "AUTOMATE RE-ENTRY", "Eliminate repetitive cross-app data entry between spreadsheets, CRM, and invoicing.", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI),
        ("Fewer Errors", "PRE-BILL CHECKS", "Validate schema fields and deduplicate client rows before anything is ever billed.", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI),
        ("Faster Billing", "DAYS  →  MINUTES", "Target: compress deal-close-to-invoice turnaround from days down into minutes.", C_PURPLE, C_PURPLE_BG, C_PURPLE_HI),
        ("Easy Adoption", "SPREADSHEET-FIRST", "Built for spreadsheet-first SMBs, agencies, and freelancers with zero migration shock.", C_CRIMSON, C_CRIMSON_BG, C_CRIMSON_HI),
    ]

    for idx, (title, badge, desc, accent, bg_tint, fg_hi) in enumerate(cards):
        r = idx // 2
        c = idx % 2
        x = MARGIN_X + c * (card_w + gap_x)
        y = start_y + r * (card_h + gap_y)

        add_rect(slide, x, y, card_w, card_h, fill=C_SURFACE, border=C_BORDER, border_pt=0.95, rounded=True, radius=0.05)
        add_rect(slide, x, y, Inches(0.085), card_h, fill=accent)

        # Title row + impact pill on right
        add_textbox(slide, x + Inches(0.34), y + Inches(0.30), Inches(2.90), Inches(0.46), title, size=22, color=C_INK, bold=True)
        add_pill(slide, x + card_w - Inches(2.28), y + Inches(0.35), Inches(1.98), Inches(0.32), badge, fill=bg_tint, border=accent, text_color=fg_hi, size=10, tracking=75)

        add_line(slide, x + Inches(0.34), y + Inches(0.88), x + card_w - Inches(0.30), y + Inches(0.88), color=C_BORDER, width_pt=0.7)
        add_textbox(slide, x + Inches(0.34), y + Inches(1.04), card_w - Inches(0.64), Inches(0.66), desc, size=14.5, color=C_MUTED, line_spacing=1.28)

    # Audience strip
    ay = Inches(6.04)
    add_rect(slide, MARGIN_X, ay, CONTENT_W, Inches(0.46), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.8, rounded=True, radius=0.16)
    add_textbox(slide, MARGIN_X + Inches(0.26), ay, Inches(1.85), Inches(0.46), "WHO IT'S FOR", size=10.5, color=C_CRIMSON_HI, bold=True, tracking=110, valign=MSO_ANCHOR.MIDDLE)
    audiences = ["Agencies", "Freelancers", "Spreadsheet-First SMBs", "Ops & Billing Teams"]
    pill_x = MARGIN_X + Inches(2.15)
    for aud in audiences:
        pw = Inches(2.22) if len(aud) > 15 else Inches(1.60)
        add_pill(slide, pill_x, ay + Inches(0.09), pw, Inches(0.28), aud, fill=C_BG, border=C_BORDER_SOFT, text_color=C_INK, size=10.5, bold=False, tracking=20)
        pill_x += pw + Inches(0.22)

    # Required footnote
    add_textbox(
        slide, MARGIN_X, Inches(6.60), CONTENT_W, Inches(0.26),
        "Note: Impact statements represent product targets, not measured production results.",
        size=10.5, color=C_MUTED, italic=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 8 — Target Value & Audience (3:10–3:30)\n"
        "Who gets the most value? Spreadsheet-first SMBs, agencies, and freelancers who want less admin, cleaner records, and faster billing without migrating to heavy ERP software. "
        "Note that these are product design targets—we're transparent that they aren't measured production metrics yet."
    )


def build_slide_9(prs: Presentation) -> None:
    """Slide 9 — 08 · Scope & Roadmap (3-column timeline with milestone spine)."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_slide_chrome(slide, "08 · Scope & Roadmap", "Demo the pipeline. Expand the platform.", 9)

    card_w = Inches(3.75)
    gap = Inches(0.361)

    # Horizontal timeline spine with 3 milestone nodes
    spine_y = Inches(1.94)
    c1 = MARGIN_X + card_w / 2
    c3 = MARGIN_X + 2 * (card_w + gap) + card_w / 2
    add_line(slide, c1, spine_y, c3, spine_y, color=C_BORDER_SOFT, width_pt=3.0)
    add_line(slide, c1, spine_y, MARGIN_X + 1 * (card_w + gap) + card_w / 2, spine_y, color=C_CRIMSON, width_pt=3.0)

    phases = [
        {
            "title": "Hackathon MVP (Now)",
            "pill": "IN SCOPE  ·  DEMO READY",
            "accent": C_CRIMSON,
            "pill_bg": C_CRIMSON_BG,
            "pill_fg": C_CRIMSON_HI,
            "active": True,
            "items": [
                "Interactive grid + AI drafting",
                "Validation & approval gate",
                "Mock CRM sync engine",
                "Invoice generator & preview",
                "Audit logs & retry queue",
            ],
        },
        {
            "title": "Phase 2",
            "pill": "INTEGRATIONS & TEAM",
            "accent": C_PURPLE,
            "pill_bg": C_PURPLE_BG,
            "pill_fg": C_PURPLE_HI,
            "active": False,
            "items": [
                "Live HubSpot, Zoho & webhooks",
                "Role-based team dashboard",
                "WhatsApp / Slack alerts",
            ],
        },
        {
            "title": "Phase 3",
            "pill": "INTELLIGENCE & SCALE",
            "accent": C_BURG_RIM,
            "pill_bg": C_BURG_BG,
            "pill_fg": C_CRIMSON_HI,
            "active": False,
            "items": [
                "AI-assisted fuzzy column mapping",
                "Automated payment reminders",
                "Multi-currency & tax engine",
            ],
        },
    ]

    card_y = Inches(2.38)
    card_h = Inches(3.62)

    for i, ph in enumerate(phases):
        x = MARGIN_X + i * (card_w + gap)
        cx = x + card_w / 2

        # Milestone dot on spine
        if ph["active"]:
            add_oval(slide, cx - Inches(0.24), spine_y - Inches(0.24), Inches(0.48), Inches(0.48), fill=C_CRIMSON, fill_alpha=26.0)
            add_oval(slide, cx - Inches(0.14), spine_y - Inches(0.14), Inches(0.28), Inches(0.28), fill=C_CRIMSON, border=C_CRIMSON_HI, border_pt=1.5)
        else:
            add_oval(slide, cx - Inches(0.13), spine_y - Inches(0.13), Inches(0.26), Inches(0.26), fill=C_BG, border=ph["accent"], border_pt=2.0)

        # Short stem down into card
        add_line(slide, cx, spine_y + Inches(0.14), cx, card_y, color=ph["accent"], width_pt=1.3)

        # Card
        add_rect(
            slide, x, card_y, card_w, card_h,
            fill=C_SURFACE_ALT if ph["active"] else C_SURFACE,
            border=C_CRIMSON if ph["active"] else C_BORDER,
            border_pt=1.45 if ph["active"] else 0.9,
            rounded=True, radius=0.05,
        )
        add_rect(slide, x, card_y, card_w, Inches(0.08), fill=ph["accent"])

        add_pill(
            slide, x + Inches(0.28), card_y + Inches(0.26), Inches(2.30), Inches(0.29),
            ph["pill"], fill=ph["pill_bg"], border=ph["accent"], text_color=ph["pill_fg"], size=10, tracking=60,
        )
        add_textbox(
            slide, x + Inches(0.28), card_y + Inches(0.68), card_w - Inches(0.56), Inches(0.42),
            ph["title"], size=19, color=C_INK, bold=True,
        )
        add_line(slide, x + Inches(0.28), card_y + Inches(1.16), x + card_w - Inches(0.28), card_y + Inches(1.16), color=C_BORDER_SOFT, width_pt=0.7)

        # Bullet items with crisp geometric dot markers
        by = card_y + Inches(1.36)
        step_y = Inches(0.42) if len(ph["items"]) == 5 else Inches(0.62)
        for j, it in enumerate(ph["items"]):
            iy = by + j * step_y
            dot_clr = ph["pill_fg"]
            add_oval(slide, x + Inches(0.30), iy + Inches(0.09), Inches(0.10), Inches(0.10), fill=dot_clr)
            add_textbox(
                slide, x + Inches(0.52), iy, card_w - Inches(0.78), Inches(0.40 if len(ph["items"]) == 5 else 0.50),
                it, size=13.5, color=C_INK if ph["active"] else C_MUTED, line_spacing=1.18,
            )

    # Bottom callout bar
    bar_y = Inches(6.22)
    add_rect(slide, MARGIN_X, bar_y, CONTENT_W, Inches(0.50), fill=C_SURFACE_ALT, border=C_BORDER, border_pt=0.85, rounded=True, radius=0.16)
    add_rect(slide, MARGIN_X, bar_y + Inches(0.09), Inches(0.07), Inches(0.32), fill=C_CRIMSON)
    add_rich_textbox(
        slide, MARGIN_X + Inches(0.26), bar_y, CONTENT_W - Inches(0.52), Inches(0.50),
        [
            ("EXTENSIBILITY:   ", 11, C_CRIMSON_HI, True, False),
            ("Because our 5 modules share decoupled contracts today, Phase 2 and Phase 3 ship as plug-in adapters—not rewrites.", 13, C_INK, False, False),
        ],
        valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 9 — Scope & Roadmap (3:30–3:55)\n"
        "We kept our hackathon scope disciplined: a rock-solid end-to-end MVP running locally today. "
        "Next in Phase 2, we plug in live HubSpot, Zoho, and webhook connectors, role-based team dashboards, and WhatsApp or Slack alerts. "
        "Phase 3 adds AI-assisted fuzzy column mapping, automated payment reminders, and multi-currency tax support."
    )


def build_slide_10(prs: Presentation) -> None:
    """Slide 10 — Closing / Q&A."""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_slide_bg(slide, C_BG)

    # Top thin edge bar
    add_rect(slide, Inches(0), Inches(0), Inches(4.5), Inches(0.06), fill=C_CRIMSON)
    add_rect(slide, Inches(4.5), Inches(0), Inches(4.4), Inches(0.06), fill=C_PURPLE)
    add_rect(slide, Inches(8.9), Inches(0), Inches(4.433), Inches(0.06), fill=C_BURGUNDY)

    # Centered atmospheric glowing rings (kept strictly inside canvas)
    cx = SLIDE_W / 2
    cy = Inches(3.55)
    add_oval(slide, cx - Inches(3.30), cy - Inches(3.30), Inches(6.60), Inches(6.60), fill=C_PURPLE, fill_alpha=7.0)
    add_oval(slide, cx - Inches(2.55), cy - Inches(2.55), Inches(5.10), Inches(5.10), fill=C_CRIMSON, fill_alpha=8.0)
    add_oval(slide, cx - Inches(2.35), cy - Inches(2.35), Inches(4.70), Inches(4.70), fill=None, border=C_BORDER_SOFT, border_pt=0.9, dashed=True, line_alpha=50.0)

    # Eyebrow
    add_textbox(
        slide, Inches(1.5), Inches(1.76), Inches(10.333), Inches(0.32),
        "CODING DUCKS   ·   OPEN INNOVATION WILDCARD TRACK",
        size=11, color=C_CRIMSON, bold=True, align=PP_ALIGN.CENTER, tracking=170, valign=MSO_ANCHOR.MIDDLE,
    )

    # Hero Title
    add_textbox(
        slide, Inches(1.5), Inches(2.22), Inches(10.333), Inches(1.06),
        "SheetBridge",
        size=60, color=C_INK, bold=True, align=PP_ALIGN.CENTER, line_spacing=1.0,
    )

    # Centered dual accent bar
    add_rect(slide, cx - Inches(1.15), Inches(3.40), Inches(1.38), Inches(0.065), fill=C_CRIMSON)
    add_rect(slide, cx + Inches(0.28), Inches(3.40), Inches(0.87), Inches(0.065), fill=C_PURPLE)

    # Tagline
    add_textbox(
        slide, Inches(1.5), Inches(3.66), Inches(10.333), Inches(0.55),
        "Keep the spreadsheet. Automate the rest.",
        size=22, color=C_MUTED, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
    )

    # Minimal 3-node bridge motif tying back to Slide 1
    my = Inches(4.56)
    nxs = [cx - Inches(1.25), cx, cx + Inches(1.25)]
    add_line(slide, nxs[0], my, nxs[2], my, color=C_BORDER_SOFT, width_pt=1.8)
    for nx, clr, rim in zip(nxs, (C_CRIMSON, C_PURPLE, C_BURGUNDY), (C_CRIMSON_HI, C_PURPLE_HI, C_CRIMSON_HI)):
        add_oval(slide, nx - Inches(0.14), my - Inches(0.14), Inches(0.28), Inches(0.28), fill=clr, border=rim, border_pt=1.2)

    # Clean CTA Pill Button
    cta_w, cta_h = Inches(3.30), Inches(0.62)
    add_rect(slide, cx - cta_w / 2 - Inches(0.05), Inches(5.05), cta_w + Inches(0.10), cta_h + Inches(0.10),
             fill=C_CRIMSON, alpha=22.0, rounded=True, radius=0.48)
    cta = add_rect(slide, cx - cta_w / 2, Inches(5.10), cta_w, cta_h, fill=C_CRIMSON, border=C_CRIMSON_HI, border_pt=1.4, rounded=True, radius=0.48)
    tf = cta.text_frame
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = "Questions & Live Demo"
    r.font.name = FONT_NAME
    r.font.size = Pt(16)
    r.font.color.rgb = C_INK
    r.font.bold = True
    set_run_tracking(r, 40)

    # Team names footer
    add_line(slide, MARGIN_X, Inches(6.48), SLIDE_W - MARGIN_X, Inches(6.48), color=C_BORDER, width_pt=0.8)
    add_textbox(
        slide, MARGIN_X, Inches(6.64), CONTENT_W, Inches(0.32),
        "Aayush Hurmade   ·   Aryan Vishwakarma   ·   Rajveer Singh Markam",
        size=13.5, color=C_INK, bold=False, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE,
    )
    add_textbox(
        slide, MARGIN_X, Inches(6.98), CONTENT_W, Inches(0.26),
        "HYPERLEARNING WINTER HACKATHON 2026   ·   10 / 10",
        size=10, color=C_MUTED, align=PP_ALIGN.CENTER, tracking=100, valign=MSO_ANCHOR.MIDDLE,
    )

    set_notes(
        slide,
        "Slide 10 — Closing & Q&A (3:55–4:10)\n"
        "That's SheetBridge by Coding Ducks: keep the spreadsheet, automate the rest. "
        "Thank you for your time—we'd love to answer your questions and jump straight into the live demo!"
    )


# ---------------------------------------------------------------------------
# Theme XML Sanitizer — replace default Office theme greens with strict palette
# ---------------------------------------------------------------------------
def sanitize_theme_xml(pptx_path: str) -> None:
    """Replace default PowerPoint theme accent colors so ZERO green RGB hex exists in the package."""
    replacement_clr_scheme = {
        "dk1": "0B090D",
        "lt1": "F8F9FA",
        "dk2": "16121A",
        "lt2": "B8B2C2",
        "accent1": "C9184A",
        "accent2": "7B2CBF",
        "accent3": "590D22",
        "accent4": "2D1B2E",
        "accent5": "7A1935",
        "accent6": "B178EC",
        "hlink": "FF4D79",
        "folHlink": "B178EC",
    }
    ns_a = "http://schemas.openxmlformats.org/drawingml/2006/main"

    tmp_fd, tmp_path = tempfile.mkstemp(suffix=".pptx")
    os.close(tmp_fd)
    try:
        with zipfile.ZipFile(pptx_path, "r") as zin, zipfile.ZipFile(tmp_path, "w", zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                data = zin.read(item.filename)
                if item.filename.startswith("ppt/theme/") and item.filename.endswith(".xml"):
                    root = etree.fromstring(data)
                    for tag, hex_val in replacement_clr_scheme.items():
                        el = root.find(f".//{{{ns_a}}}{tag}")
                        if el is not None:
                            for child in list(el):
                                el.remove(child)
                            srgb = etree.SubElement(el, f"{{{ns_a}}}srgbClr")
                            srgb.set("val", hex_val)
                    data = etree.tostring(root, xml_declaration=True, encoding="UTF-8", standalone=True)
                zout.writestr(item, data)
        shutil.move(tmp_path, pptx_path)
    except Exception:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
        raise


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main() -> None:
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H

    # Set clean presentation metadata
    prs.core_properties.title = "SheetBridge — AI-Assisted Excel-to-CRM-to-Invoicing Pipeline"
    prs.core_properties.author = "Coding Ducks (Aayush Hurmade, Aryan Vishwakarma, Rajveer Singh Markam)"
    prs.core_properties.subject = "Open Innovation Wildcard Track — Hyperlearning Winter Hackathon 2026"

    build_slide_1(prs)
    build_slide_2(prs)
    build_slide_3(prs)
    build_slide_4(prs)
    build_slide_5(prs)
    build_slide_6(prs)
    build_slide_7(prs)
    build_slide_8(prs)
    build_slide_9(prs)
    build_slide_10(prs)

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "SheetBridge_Final.pptx")
    prs.save(out_path)
    sanitize_theme_xml(out_path)
    print(f"Generated: {out_path}")
    print(f"Slides: {len(prs.slides)} | Dimensions: {prs.slide_width.inches:.3f} in x {prs.slide_height.inches:.3f} in")


if __name__ == "__main__":
    main()
