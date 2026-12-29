"""Makes the share image (public/og.png, 1200x630) and the home-screen icon (public/apple-touch-icon.png, 180x180) from
the logo, public/favicon.svg.

    python3 scripts/make_brand_images.py

Needs Pillow, rsvg-convert and the Anton and Inter fonts (the paths below). The PNGs are committed, so this only runs when the look changes."""
from PIL import Image, ImageDraw, ImageFont
import io, pathlib, subprocess
out = pathlib.Path(__file__).resolve().parent.parent / "public"
INTER, ANTON = "/usr/share/fonts/opentype/inter/", "/usr/share/fonts/truetype/google-fonts/ofl/anton/Anton-Regular.ttf"
CREAM, GREEN, MUTED = "#F3E9CF", "#163B2D", "#4B5A50"
logo = lambda n: Image.open(io.BytesIO(subprocess.run(["rsvg-convert", "-w", str(n), "-h", str(n), str(out / "favicon.svg")], check=True, capture_output=True).stdout)).convert("RGBA")

im = Image.new("RGB", (1200, 630), CREAM); d = ImageDraw.Draw(im)
m = logo(440); im.paste(m, (64, 95), m)
for i, w in enumerate(("TENNESSEE", "VALLEY", "ANGLER")): d.text((556, 92 + i * 128), w, font=ImageFont.truetype(ANTON, 118), fill=GREEN)
d.text((560, 510), "Modern tools for the Southeast angler", font=ImageFont.truetype(INTER + "Inter-Regular.otf", 32), fill=MUTED)
im.save(out / "og.png", optimize=True)

ic = Image.new("RGB", (180, 180), CREAM); m = logo(164); ic.paste(m, (8, 8), m)
ic.save(out / "apple-touch-icon.png", optimize=True)
print("wrote og.png and apple-touch-icon.png")
