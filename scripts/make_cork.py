# Draws the Fly Board's cork, a seamless tile: public/board/cork.jpg. Run: python3 scripts/make_cork.py
import numpy as np
from PIL import Image
rng = np.random.default_rng(7); N = 640
def blur(a, s):
    f = np.fft.fftfreq(N); k = np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None, :] ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(a) * k))
def noise(s):
    a = blur(rng.standard_normal((N, N)), s); return (a - a.mean()) / a.std()
def cells(n):  # wrapped nearest-point cells: cork is pressed granules
    p = rng.random((n, 2)) * N; y, x = np.mgrid[0:N, 0:N]; best = np.full((N, N), 1e9); sec = best.copy(); idx = np.zeros((N, N), int)
    jx, jy = x + noise(4) * 2.5, y + noise(4) * 2.5
    for i, (px, py) in enumerate(p):
        dx = np.abs(jx - px); dx = np.minimum(dx, N - dx); dy = np.abs(jy - py); dy = np.minimum(dy, N - dy)
        d = np.hypot(dx, dy); c = d < best; sec = np.where(c, best, np.minimum(sec, d)); idx = np.where(c, i, idx); best = np.where(c, d, best)
    return idx, sec - best
idx, edge = cells(1500)
tone = rng.normal(0, 1, 1500)[idx]
base = np.array([190, 146, 98], float)
v = tone * 9 + noise(1) * 5 + noise(14) * 4 - np.clip(2.2 - edge, 0, 2.2) * 9
img = base + v[..., None] * np.array([1, .95, .8])
dark = rng.random(1500)[idx] < .05   # the bark flecks
img[dark] = img[dark] * .62 + np.array([20, 8, 0])
Image.fromarray(np.clip(img, 0, 255).astype("uint8")).save("public/board/cork.jpg", quality=80)
