#!/usr/bin/env python3
"""Cuts the pictures for the hunting pages (public/birds/) from full scans of Audubon's prints.

    python3 -I scripts/make_hunting_art.py <folder with the scans>

The prints are from The Birds of America, engraved by Robert Havell after John James Audubon, 1827 to 1838, and are in the
public domain. The scans came from github.com/nathanbuchar/audubon-bird-plates, which asks for the credit line shown on
each page. The grouse is the National Gallery of Art's print, already in public/grouse/img/. For a new bird, add its scan
and three boxes (left, top, right, bottom as fractions of the scan): the wide picture across the top, and the whole print.
The paper is tinted to the page's own color so the picture has no hard edge."""
import os, sys
from PIL import Image, ImageChops
Image.MAX_IMAGE_PIXELS = None
LINEN = (0xE6, 0xE7, 0xDD)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
out = os.path.join(root, "public", "birds"); os.makedirs(out, exist_ok=True)
#        scan                            wide picture                 whole print
BIRDS = {
    "dove": ("plate-17-carolina-pigeon.jpg", (.045, .115, .895, .515), (.03, .02, .97, .985)),
    "sandhill-crane": ("plate-261-hooping-crane.jpg", (.07, .062, .985, .468), (.02, .02, .98, .985)),
    "duck": ("plate-221-mallard-duck.jpg", (.092, .06, .925, .925), (0, 0, 1, 1)),
}
def box(im, b): return im.crop(tuple(int(v * s) for v, s in zip(b, im.size * 2)))
def tint(im): return ImageChops.multiply(im, Image.new("RGB", im.size, LINEN))
def fit(im, w, h, top=.5):
    """Fills w by h, cutting what doesn't fit; `top` is how far down the cut starts."""
    s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, round((im.height - h) * top); return im.crop((x, y, x + w, y + h))
def save(im, name, q=78):
    p = os.path.join(out, "audubon-" + name); im.save(p, quality=q, optimize=True, progressive=True); print(name, im.size, os.path.getsize(p) // 1024, "KB")
def sizes(wide, key, top):
    save(fit(wide, 1200, 630, top), key + "-share.jpg"); save(fit(wide, 640, 280, top), key + "-card.jpg")
for key, (scan, w, p) in BIRDS.items():
    im = Image.open(os.path.join(sys.argv[1], scan)).convert("RGB")
    wide = tint(box(im, w)); full = tint(box(im, p))
    for n in (2000, 1000): save(wide.resize((n, round(wide.height * n / wide.width)), Image.LANCZOS), f"{key}-{n}.jpg", 74)
    save(full.resize((1100, round(full.height * 1100 / full.width)), Image.LANCZOS), key + "-print.jpg", 76)
    sizes(wide, key, {"sandhill-crane": .06, "dove": .1, "duck": 0}.get(key, .3))
sizes(Image.open(os.path.join(root, "public/grouse/img/ruffed-grouse-2400.jpg")).convert("RGB"), "grouse", .3)
