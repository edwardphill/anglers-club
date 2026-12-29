"""Makes the share image (public/og.png, 1200x630) and the home-screen icon (public/apple-touch-icon.png, 180x180) from
the logo, public/favicon.svg.

    python3 scripts/make_brand_images.py

Needs Pillow, rsvg-convert and the Anton and Inter fonts (the paths below). The PNGs are committed, so this only runs when the look changes."""
from PIL import Image, ImageDraw, ImageFont
import io, pathlib, subprocess
out = pathlib.Path(__file__).resolve().parent.parent / "public"
INTER, ANTON = "/usr/share/fonts/opentype/inter/", "/usr/share/fonts/truetype/google-fonts/ofl/anton/Anton-Regular.ttf"
CREAM, RED = "#F1E2C4", "#A8321F"
square = (out / "favicon.svg").read_text().replace(' rx="10"', "").encode()
logo = lambda n: Image.open(io.BytesIO(subprocess.run(["rsvg-convert", "-w", str(n), "-h", str(n)], input=square, check=True, capture_output=True).stdout)).convert("RGBA")

im = Image.new("RGB", (1200, 630), RED); d = ImageDraw.Draw(im)
d.text((600, 235), "TVA", font=ImageFont.truetype(ANTON, 330), fill=CREAM, anchor="mm")
d.text((600, 470), "TENNESSEE VALLEY ANGLER", font=ImageFont.truetype(ANTON, 74), fill=CREAM, anchor="mm")
d.text((600, 556), "Tools for Southern Appalachian anglers", font=ImageFont.truetype(INTER + "Inter-Regular.otf", 30), fill="#E3C9A0", anchor="mm")
im.save(out / "og.png", optimize=True)

logo(180).convert("RGB").save(out / "apple-touch-icon.png", optimize=True)   # the phone rounds the corners itself
print("wrote og.png and apple-touch-icon.png")
