"""Build Huemeld's self-hosted fonts (huemeld/fonts/).

Fredoka (the display font) has no Turkish İ, Ş, ş, Ğ or ğ, so browsers borrowed
those letters from another font and they looked broken. This script takes the
Fredoka variable font (Google Fonts "latin" subset), makes static instances at the
weights the game uses (500/600/700) and adds the five letters, built only from
Fredoka's own shapes:

  İ  = I + the dot of "i"           (raised to capital height, like Ï vs ï)
  Ş ş = S/s + Fredoka's cedilla      (placed the way Ç/ç place it)
  Ğ ğ = G/g + a breve                (the lower half of Fredoka's ring accent,
                                      with round ends, placed like Å/å's ring)

Nunito (the UI font) already covers Turkish; its two subset files are copied as is.
Both fonts are SIL OFL 1.1 with no Reserved Font Name (licenses in fonts/).

Usage (needs fonttools, brotli, skia-pathops):
  python3 build-fonts.py <fredoka-latin.woff2> <nunito-latin.woff2> <nunito-latinext.woff2> <outdir>
Sources: https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700
         https://fonts.googleapis.com/css2?family=Nunito:wght@600;700;800
"""
import math
import shutil
import sys

import pathops
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.varLib import instancer

WEIGHTS = [500, 600, 700]


def outline(font, name):
    """The glyph's outline as a pathops Path (components decomposed)."""
    gs = font.getGlyphSet()
    rec = DecomposingRecordingPen(gs)
    gs[name].draw(rec)
    path = pathops.Path()
    rec.replay(path.getPen())
    return path


def bbox(font, name):
    b = outline(font, name).bounds
    return b  # (xMin, yMin, xMax, yMax)


def add_simple(font, name, path, adv=0):
    """Add a simple glyph drawn from a pathops Path, zero-width unless adv given."""
    pen = TTGlyphPen(None)
    path.draw(Cu2QuPen(pen, max_err=0.5, reverse_direction=False))   # TrueType outlines are quadratic
    font["glyf"][name] = pen.glyph()
    font["hmtx"][name] = (adv, int(path.bounds[0]))
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])


def add_composite(font, name, parts, adv, lsb):
    g = Glyph()
    g.numberOfContours = -1
    g.components = []
    for gname, x, y in parts:
        c = GlyphComponent()
        c.glyphName, c.x, c.y, c.flags = gname, int(round(x)), int(round(y)), 0x4  # ROUND_XY_TO_GRID
        g.components.append(c)
    g.components[0].flags |= 0x200  # USE_MY_METRICS: advance comes from the base letter
    font["glyf"][name] = g
    font["hmtx"][name] = (adv, lsb)
    order = font.getGlyphOrder()
    if name not in order:
        font.setGlyphOrder(order + [name])


def comp_offset(font, composite, mark):
    for c in font["glyf"][composite].components:
        if c.glyphName == mark:
            return c.x, c.y
    raise KeyError((composite, mark))


def centre_x(font, name):
    b = bbox(font, name)
    return (b[0] + b[2]) / 2


def patch(font):
    glyf, hmtx, cmap = font["glyf"], font["hmtx"], font.getBestCmap()
    assert all(cp not in cmap for cp in (0x130, 0x15E, 0x15F, 0x11E, 0x11F)), "already has Turkish letters"

    # --- the dot: the dot contour of "i" --------------------------------------
    # (picked by position, not by subtracting "dotless i": the two stems differ slightly)
    i_path = outline(font, "i")
    top = max(i_path.contours, key=lambda c: c.bounds[1])          # the contour that starts highest = the dot
    dot = pathops.Path()
    top.draw(dot.getPen())
    add_simple(font, "uni0307", dot)
    # capital height lift = how much higher the dieresis sits on Ï than on ï
    lift = comp_offset(font, "Idieresis", "uni0308")[1] - comp_offset(font, "idieresis", "uni0308")[1]
    dcx = (dot.bounds[0] + dot.bounds[2]) / 2
    add_composite(font, "Idotaccent", [("I", 0, 0), ("uni0307", centre_x(font, "I") - dcx, lift)],
                  hmtx["I"][0], hmtx["I"][1])

    # --- cedilla: placed under S/s the way Ç/ç place it under C/c ---------------
    for base, ref, refbase in (("S", "Ccedilla", "C"), ("s", "ccedilla", "c")):
        mx, my = comp_offset(font, ref, "uni0327")
        dx = mx + centre_x(font, base) - centre_x(font, refbase)
        dy = my + bbox(font, base)[1] - bbox(font, refbase)[1]
        add_composite(font, "Scedilla" if base == "S" else "scedilla",
                      [(base, 0, 0), ("uni0327", dx, dy)], hmtx[base][0], hmtx[base][1])

    # --- breve: lower half of the ring accent, round-capped ---------------------
    ring = outline(font, "uni030A")
    x0, y0, x1, y1 = ring.bounds
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cut = cy + (y1 - y0) * 0.06                       # keep a touch above the middle: tips curl up
    box = pathops.Path()
    pen = box.getPen()
    pen.moveTo((x0 - 50, y0 - 50)); pen.lineTo((x1 + 50, y0 - 50)); pen.lineTo((x1 + 50, cut)); pen.lineTo((x0 - 50, cut)); pen.closePath()
    half = pathops.op(ring, box, pathops.PathOp.INTERSECTION)
    # stroke thickness from the ring: outer radius minus inner (hole) radius
    outer_r = (x1 - x0) / 2
    # measure the stroke along the horizontal through the centre
    inner_r = None
    for c in ring.contours:
        b = c.bounds
        w = (b[2] - b[0]) / 2
        if w < outer_r - 1:
            inner_r = w
    t = (outer_r - (inner_r if inner_r is not None else outer_r * 0.45))
    mid = outer_r - t / 2                              # radius of the stroke's centre line
    caps = pathops.Path()
    for sgn in (-1, 1):
        # where the centre line meets the cut
        dyc = cut - cy
        ex = cx + sgn * math.sqrt(max(mid * mid - dyc * dyc, 0))
        p = caps.getPen()
        r, k = t / 2, 0.5523 * t / 2
        p.moveTo((ex + r, cut)); p.curveTo((ex + r, cut + k), (ex + k, cut + r), (ex, cut + r))
        p.curveTo((ex - k, cut + r), (ex - r, cut + k), (ex - r, cut)); p.curveTo((ex - r, cut - k), (ex - k, cut - r), (ex, cut - r))
        p.curveTo((ex + k, cut - r), (ex + r, cut - k), (ex + r, cut)); p.closePath()
    breve = pathops.op(half, caps, pathops.PathOp.UNION)
    add_simple(font, "uni0306", breve)
    for base, ref, refbase in (("G", "Aring", "A"), ("g", "aring", "a")):
        mx, my = comp_offset(font, ref, "uni030A")
        dx = mx + centre_x(font, base) - centre_x(font, refbase)
        dy = my + (bbox(font, base)[3] - bbox(font, refbase)[3]) * 0.5   # half the height difference
        add_composite(font, "Gbreve" if base == "G" else "gbreve",
                      [(base, 0, 0), ("uni0306", dx, dy)], hmtx[base][0], hmtx[base][1])

    # --- character map ------------------------------------------------------------
    new = {0x130: "Idotaccent", 0x15E: "Scedilla", 0x15F: "scedilla", 0x11E: "Gbreve", 0x11F: "gbreve",
           0x307: "uni0307", 0x306: "uni0306"}
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap.update(new)
    font["maxp"].numGlyphs = len(font.getGlyphOrder())
    for name in ("Idotaccent", "Scedilla", "scedilla", "Gbreve", "gbreve", "uni0307", "uni0306"):
        glyf[name].recalcBounds(glyf)
    font["post"].formatType = 3.0   # no glyph-name table to keep in sync


def main():
    fred, nun_latin, nun_ext, out = sys.argv[1:5]
    for w in WEIGHTS:
        f = TTFont(fred)
        f = instancer.instantiateVariableFont(f, {"wght": w}, updateFontNames=False)
        for t in ("STAT", "HVAR", "MVAR"):
            if t in f:
                del f[t]
        patch(f)
        name = f["name"]
        for rec in name.names:
            if rec.nameID in (1, 4, 16):
                rec.string = "Fredoka Huemeld"
            elif rec.nameID == 6:
                rec.string = "FredokaHuemeld-W%d" % w
        f["OS/2"].usWeightClass = w
        f.flavor = "woff2"
        f.save(f"{out}/fredoka-{w}.woff2")
        print("wrote", f"fredoka-{w}.woff2")
    shutil.copyfile(nun_latin, f"{out}/nunito-latin.woff2")
    shutil.copyfile(nun_ext, f"{out}/nunito-latin-ext.woff2")
    print("copied nunito")


if __name__ == "__main__":
    main()
