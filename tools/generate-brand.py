"""Builds the SARA wordmark plus icon/splash assets.

Typeface: Bodoni Moda SemiBold (SIL Open Font License), letters narrowed and overlapped in an
interlocking editorial composition (thin hairlines crossing thick stems). Positions are in multiples of the cap height (H).
Run: python3 tools/generate-brand.py   (needs Pillow + numpy, and node_modules installed)
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..')
FONT = os.path.join(ROOT, 'node_modules/@expo-google-fonts/bodoni-moda/600SemiBold/BodoniModa_600SemiBold.ttf')
OUT = os.path.join(ROOT, 'assets/brand')

# (letter, left ink edge in cap heights, horizontal scale). The A's thin left leg slides into the S,
# R's stem sits on the A's thick leg, and the last A's hairline crosses R's tail.
LAYOUT = [('S', 0.00, 1.00), ('A', 0.46, 0.90), ('R', 1.00, 0.95), ('A', 1.52, 0.95)]


def glyph(ch, f, cap_top, baseline, x_scale=1.0):
    w = int(f.getlength(ch)) + 40
    img = Image.new('L', (w, baseline + 40), 0)
    ImageDraw.Draw(img).text((20, baseline), ch, font=f, fill=255, anchor='ls')
    l, _, r, _ = img.getbbox()
    img = img.crop((l, cap_top, r, baseline + 40))
    return img.resize((max(1, int(img.width * x_scale)), img.height), Image.LANCZOS)


def wordmark(cap_px, color):
    size = int(cap_px / 0.766)  # Bodoni Moda cap height ≈ 0.766 em
    f = ImageFont.truetype(FONT, size)
    baseline = int(size * 1.2)
    cap_top = baseline - int(cap_px * 1.04)  # include overshoot of S/A apex
    glyphs = [(glyph(ch, f, cap_top, baseline, sc), x) for ch, x, sc in LAYOUT]
    width = max(int(x * cap_px) + g.width for g, x in glyphs)
    height = max(g.height for g, _ in glyphs)
    acc = np.zeros((height, width), dtype=np.uint8)
    for g, x in glyphs:
        layer = np.zeros_like(acc)
        ox = int(x * cap_px)
        arr = np.array(g)
        layer[: arr.shape[0], ox: ox + arr.shape[1]] = arr
        acc = np.maximum(acc, layer)
    mask = Image.fromarray(acc)
    mask = mask.crop(mask.getbbox())
    img = Image.new('RGBA', mask.size, color + (0,))
    img.putalpha(mask)
    return img


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    white = wordmark(700, (255, 255, 255))
    white.save(os.path.join(OUT, 'wordmark-white.png'))
    wordmark(700, (0, 0, 0)).save(os.path.join(OUT, 'wordmark-black.png'))
    print('wordmark aspect', round(white.width / white.height, 3))

    icon = Image.new('RGBA', (1024, 1024), (0, 0, 0, 255))
    wm = white.resize((820, int(820 * white.height / white.width)), Image.LANCZOS)
    icon.alpha_composite(wm, ((1024 - wm.width) // 2, (1024 - wm.height) // 2))
    icon.save(os.path.join(OUT, 'icon.png'))

    fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    wm2 = white.resize((580, int(580 * white.height / white.width)), Image.LANCZOS)
    fg.alpha_composite(wm2, ((1024 - wm2.width) // 2, (1024 - wm2.height) // 2))
    fg.save(os.path.join(OUT, 'adaptive-foreground.png'))

    W, H = 920, 2000
    prev = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    big = white.resize((W, int(W * white.height / white.width)), Image.LANCZOS)
    prev.alpha_composite(big, (0, 1640 - big.height))
    prev.save(os.path.join(OUT, 'splash-preview.png'))
