"""Builds the SARA wordmark (Bodoni Moda Regular, OFL) with overlapping letters, plus icon/splash assets."""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..')
FONT = os.path.join(ROOT, 'node_modules/@expo-google-fonts/bodoni-moda/400Regular/BodoniModa_400Regular.ttf')
OUT = os.path.join(ROOT, 'assets/brand')
# Per-pair overlap as a fraction of font size (negative = letters overlap).
KERN = {'SA': -0.16, 'AR': -0.20, 'RA': -0.19}


def wordmark(height_px, color):
    size = int(height_px * 1.42)
    f = ImageFont.truetype(FONT, size)
    word = 'SARA'
    xs, x = [], 0.0
    for i, ch in enumerate(word):
        xs.append(x)
        x += f.getlength(ch)
        if i + 1 < len(word):
            x += KERN.get(ch + word[i + 1], -0.15) * size
    w = int(x) + 4
    canvas = Image.new('L', (w, size * 2), 0)
    for ch, px in zip(word, xs):
        layer = Image.new('L', canvas.size, 0)
        ImageDraw.Draw(layer).text((px, size * 1.5), ch, font=f, fill=255, anchor='ls')
        canvas = Image.fromarray(__import__('numpy').maximum(__import__('numpy').array(canvas), __import__('numpy').array(layer)))
    bbox = canvas.getbbox()
    mask = canvas.crop(bbox)
    img = Image.new('RGBA', mask.size, color + (0,))
    img.putalpha(mask)
    return img


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    white = wordmark(600, (255, 255, 255))
    black = wordmark(600, (0, 0, 0))
    white.save(os.path.join(OUT, 'wordmark-white.png'))
    black.save(os.path.join(OUT, 'wordmark-black.png'))
    print('wordmark aspect', white.width / white.height)
    # App icon: black square, wordmark centred, ~82% width.
    icon = Image.new('RGBA', (1024, 1024), (0, 0, 0, 255))
    wm = white.resize((840, int(840 * white.height / white.width)), Image.LANCZOS)
    icon.alpha_composite(wm, ((1024 - wm.width) // 2, (1024 - wm.height) // 2 + 20))
    icon.save(os.path.join(OUT, 'icon.png'))
    # Android adaptive foreground: content inside the 66% safe zone, transparent bg.
    fg = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    wm2 = white.resize((600, int(600 * white.height / white.width)), Image.LANCZOS)
    fg.alpha_composite(wm2, ((1024 - wm2.width) // 2, (1024 - wm2.height) // 2 + 14))
    fg.save(os.path.join(OUT, 'adaptive-foreground.png'))
    # Preview of the start screen at phone proportions.
    W, H = 920, 2000
    prev = Image.new('RGBA', (W, H), (0, 0, 0, 255))
    big = white.resize((W, int(W * white.height / white.width)), Image.LANCZOS)
    prev.alpha_composite(big, (0, H - big.height - 360))
    prev.save(os.path.join(ROOT, 'assets/brand/splash-preview.png'))
