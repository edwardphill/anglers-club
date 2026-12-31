#!/usr/bin/env python3
"""Makes data/cast-picture.json, what lib/cast-picture.js draws the picture on a Cast Map text from: the logo's letters as
outlines, since the server has no fonts, and the home page map without its town names, which would be too small to read.
Run it again when public/cast-map-base.svg or the logo font changes:
    pip install fonttools brotli && python3 scripts/make_cast_picture.py
"""
import json, re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen

root = Path(__file__).resolve().parent.parent
font = TTFont(root / "public/fonts/anton-tv.woff2")
cmap, glyphs = font.getBestCmap(), font.getGlyphSet()
letters = {}
for ch in "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .,'&()-/?#":
    pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
    glyphs[cmap[ord(ch)]].draw(pen)
    letters[ch] = [glyphs[cmap[ord(ch)]].width, pen.getCommands()]
svg = (root / "public/cast-map-base.svg").read_text()
inner = re.sub(r"<style>.*?</style>|<text.*?</text>", "", svg[svg.index(">") + 1:svg.rindex("</svg>")], flags=re.S).strip()
# The page's copy stops at the home page's frame; a river near its edge needs the land beyond it.
inner = inner.replace('x="214" y="84" width="290" height="165"', 'x="-300" y="-200" width="1300" height="900"')
out = {"em": font["head"].unitsPerEm, "cap": font["OS/2"].sCapHeight, "letters": letters, "map": inner}
(root / "data/cast-picture.json").write_text(json.dumps(out, separators=(",", ":")) + "\n")
print(len(json.dumps(out)) // 1024, "KB")
