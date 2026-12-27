"""
Programmatic audit for SheetBridge_Final.pptx:
  1. Slide count == 10 and dimensions == 13.333" x 7.5" (16:9)
  2. Strict color compliance: ZERO green RGB hex values anywhere across ALL XML parts in the .pptx zip
  3. Canvas bounds check: no shape extends outside [0, 13.333"] x [0, 7.5"]
     (allowing decorative off-edge ambient ovals explicitly noted)
  4. Text-box overlap check: checks text-bearing shapes whose visible text boxes overlap
  5. Font readability check: reports min/max/distribution of font sizes
  6. Speaker notes populated on every slide
"""

from __future__ import annotations

import os
import re
import zipfile
from collections import Counter
from pptx import Presentation
from pptx.util import Emu


PPTX_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "SheetBridge_Final.pptx")
TOLERANCE_IN = 0.02


def is_greenish(hex_code: str) -> bool:
    """Return True if a 6-char hex RGB color is green-dominant or noticeably green-tinted."""
    h = hex_code.upper().lstrip("#")
    if len(h) != 6:
        return False
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    # Near-neutral whites/grays/blacks (exact #F8F9FA white allowed)
    if max(r, g, b) - min(r, g, b) <= 4:
        return False
    # Green-dominant or visibly green hue
    return g >= r and g >= b and (g - min(r, b)) > 8


def boxes_overlap(a, b, pad=0.01) -> bool:
    ax1, ay1, ax2, ay2 = a
    bx1, by1, bx2, by2 = b
    return (ax1 + pad < bx2) and (ax2 - pad > bx1) and (ay1 + pad < by2) and (ay2 - pad > by1)


def main() -> None:
    assert os.path.exists(PPTX_PATH), f"Missing {PPTX_PATH}"
    prs = Presentation(PPTX_PATH)
    w_in = prs.slide_width / 914400
    h_in = prs.slide_height / 914400

    print("=== 1. DIMENSIONS & SLIDE COUNT ===")
    print(f"File: {PPTX_PATH} ({os.path.getsize(PPTX_PATH):,} bytes)")
    print(f"Slides: {len(prs.slides)} (expected 10)")
    print(f"Dimensions: {w_in:.3f} in x {h_in:.3f} in (ratio {w_in/h_in:.4f})")
    dim_ok = (len(prs.slides) == 10) and (abs(w_in - 13.333) < 0.01) and (abs(h_in - 7.5) < 0.01)
    print("PASS" if dim_ok else "FAIL")

    print("\n=== 2. COLOR COMPLIANCE (FULL ZIP XML SCAN) ===")
    all_hex: dict[str, set[str]] = {}
    green_hits: list[tuple[str, str]] = []
    pat = re.compile(r'srgbClr[^>]*val="([0-9A-Fa-f]{6})"')
    with zipfile.ZipFile(PPTX_PATH, "r") as zf:
        for name in zf.namelist():
            if not name.endswith(".xml"):
                continue
            txt = zf.read(name).decode("utf-8", errors="ignore")
            for hx in pat.findall(txt):
                hxu = hx.upper()
                all_hex.setdefault(hxu, set()).add(name)
                if is_greenish(hxu):
                    green_hits.append((hxu, name))
    print(f"Unique srgbClr hex colors in entire .pptx: {len(all_hex)}")
    for hx in sorted(all_hex):
        print(f"  #{hx}  ({len(all_hex[hx])} XML parts)")
    print(f"Green-tinted violations: {len(green_hits)}")
    for hx, nm in green_hits:
        print(f"  VIOLATION: #{hx} in {nm}")
    color_ok = len(green_hits) == 0
    print("PASS" if color_ok else "FAIL")

    print("\n=== 3. CANVAS BOUNDS CHECK ===")
    oob_issues = []
    ambient_overflow = []
    for s_idx, slide in enumerate(prs.slides, 1):
        for sh in slide.shapes:
            x1 = sh.left / 914400
            y1 = sh.top / 914400
            x2 = x1 + sh.width / 914400
            y2 = y1 + sh.height / 914400
            out = (x1 < -TOLERANCE_IN or y1 < -TOLERANCE_IN or x2 > w_in + TOLERANCE_IN or y2 > h_in + TOLERANCE_IN)
            if out:
                has_text = sh.has_text_frame and sh.text_frame.text.strip() != ""
                entry = (s_idx, sh.name, sh.shape_type, round(x1, 3), round(y1, 3), round(x2, 3), round(y2, 3))
                oob_issues.append(entry)
    print(f"Content/border shapes out of bounds: {len(oob_issues)}")
    for e in oob_issues:
        print(f"  OOB: Slide {e[0]} {e[1]} ({e[2]}): ({e[3]}, {e[4]}) -> ({e[5]}, {e[6]})")
    print(f"Decorative ambient background ovals extending past canvas edge: {len(ambient_overflow)}")
    for e in ambient_overflow:
        print(f"  AMBIENT: Slide {e[0]} {e[1]}: ({e[3]}, {e[4]}) -> ({e[5]}, {e[6]})")
    bounds_ok = len(oob_issues) == 0
    print("PASS" if bounds_ok else "FAIL")

    print("\n=== 4. TEXT-BOX OVERLAP CHECK ===")
    overlap_issues = []
    for s_idx, slide in enumerate(prs.slides, 1):
        text_boxes = []
        for sh in slide.shapes:
            if sh.has_text_frame and sh.text_frame.text.strip():
                x1 = sh.left / 914400
                y1 = sh.top / 914400
                x2 = x1 + sh.width / 914400
                y2 = y1 + sh.height / 914400
                text_boxes.append((sh.name, sh.text_frame.text.strip().replace("\n", " ")[:40], (x1, y1, x2, y2)))
        for i in range(len(text_boxes)):
            for j in range(i + 1, len(text_boxes)):
                n1, t1, b1 = text_boxes[i]
                n2, t2, b2 = text_boxes[j]
                if boxes_overlap(b1, b2):
                    overlap_issues.append((s_idx, n1, t1, n2, t2))
    print(f"Overlapping text shapes: {len(overlap_issues)}")
    for o in overlap_issues:
        print(f"  OVERLAP Slide {o[0]}: '{o[2]}' ({o[1]}) <-> '{o[4]}' ({o[3]})")
    overlap_ok = len(overlap_issues) == 0
    print("PASS" if overlap_ok else "FAIL")

    print("\n=== 5. FONT READABILITY CHECK ===")
    sizes = Counter()
    fonts = Counter()
    too_small = []
    for s_idx, slide in enumerate(prs.slides, 1):
        for sh in slide.shapes:
            if not sh.has_text_frame:
                continue
            for p in sh.text_frame.paragraphs:
                for r in p.runs:
                    if not r.text.strip():
                        continue
                    sz = r.font.size.pt if r.font.size else None
                    if sz is not None:
                        sizes[round(sz, 1)] += 1
                        if sz < 10.0:
                            too_small.append((s_idx, sz, r.text[:30]))
                    fonts[r.font.name or "(inherited)"] += 1
    print(f"Fonts used: {dict(fonts)}")
    print(f"Font sizes (min={min(sizes)} pt, max={max(sizes)} pt):")
    for sz in sorted(sizes):
        print(f"  {sz:>5.1f} pt : {sizes[sz]} runs")
    print(f"Runs below 10.0 pt: {len(too_small)}")
    font_ok = len(too_small) == 0
    print("PASS" if font_ok else "FAIL")

    print("\n=== 6. SPEAKER NOTES CHECK ===")
    notes_missing = []
    for s_idx, slide in enumerate(prs.slides, 1):
        txt = slide.notes_slide.notes_text_frame.text.strip() if slide.has_notes_slide else ""
        words = len(txt.split())
        print(f"  Slide {s_idx:02d}: {words:3d} words")
        if words < 15:
            notes_missing.append(s_idx)
    notes_ok = len(notes_missing) == 0
    print("PASS" if notes_ok else "FAIL")

    all_ok = dim_ok and color_ok and bounds_ok and overlap_ok and font_ok and notes_ok
    print(f"\n=== OVERALL AUDIT: {'ALL CHECKS PASSED' if all_ok else 'ISSUES FOUND'} ===")
    if not all_ok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
