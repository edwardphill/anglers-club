# Writes lib/challenge-art.js: the lettering and ridges of the three-state badge as plain SVG paths, so the badge draws the
# same on the page, in a saved picture and in a link preview, with no font to load.
#     pip install fonttools brotli && python3 scripts/make_challenge_badge.py        (only when the badge changes)
import math, json, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
font = TTFont(os.path.join(root, "public/fonts/anton-tv.woff2"))
glyphs, cmap, upm, cap = font.getGlyphSet(), font.getBestCmap(), font["head"].unitsPerEm, font["OS/2"].sCapHeight
num = lambda v: ("%.1f" % v).rstrip("0").rstrip(".")

def glyph(ch, t):
    pen = SVGPathPen(glyphs, ntos=num); glyphs[cmap[ord(ch)]].draw(TransformPen(pen, t)); return pen.getCommands()
def adv(ch, s): return glyphs[cmap[ord(ch)]].width * s
# Letters on a circle around (200, 200). `r` is the baseline; `up` reads along the top, otherwise along the bottom.
def ring(text, height, r, space, up):
    s = height / cap; widths = [adv(c, s) + space for c in text]; at = -(sum(widths) - space) / 2; out = []
    for c, w in zip(text, widths):
        a = (at + (w - space) / 2) / (r + (height / 2 if up else -height / 2)); at += w; half = (w - space) / 2
        if up: cs, sn, x, y = math.cos(a), math.sin(a), 200 + r * math.sin(a), 200 - r * math.cos(a)
        else: cs, sn, x, y = math.cos(-a), math.sin(-a), 200 + r * math.sin(a), 200 + r * math.cos(a)
        # font units (y up) -> scaled, centred on the letter, turned, moved
        if c != " ": out.append(glyph(c, (s * cs, s * sn, s * sn, -s * cs, x - half * cs, y - half * sn)))
    return "".join(out)
def line(text, height, cx, base, space=0):
    s = height / cap; x = cx - (sum(adv(c, s) + space for c in text) - space) / 2; out = []
    for c in text: out.append(glyph(c, (s, 0, 0, -s, x, base))); x += adv(c, s) + space
    return "".join(out)
# Three ridgelines, back to front, each with its own shape.
def ridge(y, bumps):
    pts = []
    for x in range(60, 341, 5): pts.append("%d,%s" % (x, num(y + sum(a * math.sin(x / l + p) for a, l, p in bumps))))
    return "M" + "L".join(pts) + "L340,340L60,340Z"
art = {
    "top": ring("THREE-STATE TROUT", 27, 146, 4.6, True),
    "year": {"2027": ring("2027", 27, 173, 6, False)},
    "first": {"2027": line("FIRST TO FINISH 2027", 18, 200, 386, 2)},
    "ridges": {"TN": ridge(180, [(6, 23, 1.2), (4, 9, 0), (2, 4.1, 2)]), "NC": ridge(227, [(5, 27, 5.8), (3.4, 11, 1), (1.6, 4.7, 0)]), "GA": ridge(274, [(4, 31, 0.6), (3, 10, 2), (1.5, 5.1, 1)])},
    "words": {"TN": line("TN", 27, 200, 215, 3), "NC": line("NC", 27, 200, 262, 3), "GA": line("GA", 27, 200, 311, 3)},
}
with open(os.path.join(root, "lib/challenge-art.js"), "w") as f:
    f.write("// Made by scripts/make_challenge_badge.py. Don't edit by hand.\nexport const ART = " + json.dumps(art, separators=(",", ":")) + ";\n")
