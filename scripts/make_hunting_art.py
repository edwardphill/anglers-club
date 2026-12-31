#!/usr/bin/env python3
"""Cuts the pictures for the hunting pages (public/birds/) from full scans of Audubon's prints.

    python3 -I scripts/make_hunting_art.py <folder with the scans>

The prints are from The Birds of America, engraved by Robert Havell after John James Audubon, 1827 to 1838, and are in the
public domain. The scans came from github.com/nathanbuchar/audubon-bird-plates, which asks for the credit line shown on
each page. The grouse is the National Gallery of Art's print, already in public/grouse/img/; its paper is cream, so it's
divided by that first. For a new bird, add its scan
and three boxes (left, top, right, bottom as fractions of the scan): the wide picture across the top, the whole print, and the
card, which is 8 by 5 and close on the heads so the cards match. Keep the plate's ragged edge out of the first and last.
The paper is tinted to the page's own color so the picture has no hard edge."""
import os, sys
from PIL import Image, ImageDraw
Image.MAX_IMAGE_PIXELS = None
LINEN = (0xE6, 0xE7, 0xDD)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
out = os.path.join(root, "public", "birds"); os.makedirs(out, exist_ok=True)
GROUSE = os.path.join(root, "public/grouse/img/ruffed-grouse-2400.jpg")
#        scan, its paper color            wide picture                 whole print              card (left, top, width)
WHITE = (255, 255, 255)
BIRDS = {
    "dove": ("plate-17-carolina-pigeon.jpg", WHITE, (.045, .115, .905, .515), (.03, .02, .97, .985), (.30, .118, .50)),
    "sandhill-crane": ("plate-261-hooping-crane.jpg", WHITE, (.07, .062, .985, .468), (.02, .02, .98, .985), (.135, .066, .52)),
    "duck": ("plate-221-mallard-duck.jpg", WHITE, (.1005, .06, .8935, .925), (0, 0, 1, 1), (.17, .062, .56)),
    "grouse": (GROUSE, (250, 239, 221), (0, 0, 1, 1), (0, 0, 1, 1), (.20, .06, .74)),
}
# The painting itself, without the paper around it, for the home page's small card (left, top, right, bottom).
WHOLE = {"dove": (.10, .10, .908, .9655), "sandhill-crane": (.142, .07, .862, .9575), "duck": (.092, .06, .905, .9605), "grouse": (0, 0, 1, 1)}
# Birds without a page: only the small card. The turkey is on "Request a State or Bird".
CARD_ONLY = {"turkey": ("plate-1-wild-turkey.jpg", (.05, .055, .945, .962))}
def small(im, key):
    mat = Image.new("RGB", (640, 480), LINEN); im.thumbnail((592, 440), Image.LANCZOS)
    mat.paste(im, ((640 - im.width) // 2, (480 - im.height) // 2)); save(mat, key + "-whole.jpg", 82)
# The engraver's little figure numbers beside the doves and the plate number over the ducks, which look like dirt once the print is cropped. The whole print keeps them.
SPECKS = {"dove": [(2600, 1480, 2670, 1540), (3885, 1725, 3925, 1775)],
    "duck": [(1100, 440, 1560, 720), (11600, 440, 12300, 720)]}
def box(im, b): return im.crop(tuple(round(v * s) for v, s in zip(b, im.size * 2)))
def tint(im, paper):
    """The print's paper becomes the page's linen. On cream paper only the light parts change, so the birds keep their warmth."""
    k = 0 if paper == WHITE else 2.5
    return Image.merge("RGB", [c.point([min(l, round(v * (1 + (l / p - 1) * (min(v, p) / p) ** k))) for v in range(256)]) for c, l, p in zip(im.split(), LINEN, paper)])
def fit(im, w, h, top=.5):
    """Fills w by h, cutting what doesn't fit; `top` is how far down the cut starts."""
    s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - w) // 2, round((im.height - h) * top); return im.crop((x, y, x + w, y + h))
def save(im, name, q=78):
    p = os.path.join(out, "audubon-" + name); im.save(p, quality=q, optimize=True, progressive=True); print(name, im.size, os.path.getsize(p) // 1024, "KB")
for key, (scan, paper, w, p, c) in BIRDS.items():
    im = Image.open(os.path.join(sys.argv[1], scan)).convert("RGB")
    save((lambda f: f.resize((1100, round(f.height * 1100 / f.width)), Image.LANCZOS))(tint(box(im, p), paper)), key + "-print.jpg", 76)
    for r in SPECKS.get(key, []): ImageDraw.Draw(im).rectangle(r, fill=paper)
    wide = tint(box(im, w), paper)
    for n in (2000, 1000): save(wide.resize((n, round(wide.height * n / wide.width)), Image.LANCZOS), f"{key}-{n}.jpg", 74)
    save(fit(wide, 1200, 630, {"sandhill-crane": .06, "dove": .1, "duck": 0}.get(key, .3)), key + "-share.jpg")
    x, y, cw = c[0] * im.width, c[1] * im.height, c[2] * im.width
    save(tint(im.crop((round(x), round(y), round(x + cw), round(y + cw * 5 / 8))), paper).resize((800, 500), Image.LANCZOS), key + "-card.jpg", 80)
    small(tint(box(im, WHOLE[key]), paper), key)
for key, (scan, b) in CARD_ONLY.items(): small(tint(box(Image.open(os.path.join(sys.argv[1], scan)).convert("RGB"), b), WHITE), key)
